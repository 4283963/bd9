package main

import (
	"log"
	"os"

	"github.com/joho/godotenv"
	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
	"kayak-gateway/internal/gateway"
	"kayak-gateway/pkg/redis"
)

func main() {
	_ = godotenv.Load()

	e := echo.New()

	e.Use(middleware.CORSWithConfig(middleware.CORSConfig{
		AllowOrigins: []string{"*"},
		AllowMethods: []string{echo.GET, echo.POST, echo.OPTIONS},
		AllowHeaders: []string{"*"},
	}))
	e.Use(middleware.Logger())
	e.Use(middleware.Recover())

	redisClient, err := redis.NewClient()
	if err != nil {
		log.Fatalf("failed to create redis client: %v", err)
	}
	defer redisClient.Close()

	log.Println("connected to redis successfully")

	hub := gateway.NewHub()
	go hub.Run()

	handler := gateway.NewHandler(redisClient, hub)

	go handler.StartRedisSubscriber()

	e.POST("/api/paddle", handler.HandlePaddleData)
	e.GET("/api/paddle/:athleteId", handler.GetLatestData)
	e.GET("/api/ws", handler.HandleWebSocket)
	e.GET("/api/health", handler.HealthCheck)
	e.POST("/api/accident/trigger/:athleteId", handler.HandleTriggerAccident)
	e.POST("/api/accident/resolve/:athleteId", handler.HandleResolveAccident)

	port := getEnv("SERVER_PORT", "8080")
	log.Printf("server starting on port %s", port)

	if err := e.Start(":" + port); err != nil {
		log.Fatalf("server error: %v", err)
	}
}

func getEnv(key, defaultValue string) string {
	value := os.Getenv(key)
	if value == "" {
		return defaultValue
	}
	return value
}

package redis

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"strconv"

	"github.com/go-redis/redis/v8"
	"kayak-gateway/internal/models"
)

var storePaddleScript = redis.NewScript(`
	local key = KEYS[1]
	local historyKey = KEYS[2]
	local channel = KEYS[3]
	local newData = ARGV[1]
	local newTimestamp = tonumber(ARGV[2])
	local newSequence = tonumber(ARGV[3])
	local athleteId = ARGV[4]

	local currentData = redis.call('GET', key)
	local shouldStore = true

	if currentData ~= false then
		local decoded = cjson.decode(currentData)
		local currentTimestamp = tonumber(decoded.timestamp)
		local currentSequence = tonumber(decoded.sequence or 0)
		
		if currentTimestamp ~= nil and currentTimestamp >= newTimestamp then
			shouldStore = false
		end
		
		if currentSequence ~= nil and currentSequence >= newSequence then
			shouldStore = false
		end
	end

	if shouldStore then
		redis.call('SET', key, newData, 'EX', 300)
		redis.call('LPUSH', historyKey, newData)
		redis.call('LTRIM', historyKey, 0, 999)
		redis.call('PUBLISH', channel, newData)
		return 1
	else
		return 0
	end
`)

type Client struct {
	rdb *redis.Client
	ctx context.Context
}

func NewClient() (*Client, error) {
	db, _ := strconv.Atoi(getEnv("REDIS_DB", "0"))

	rdb := redis.NewClient(&redis.Options{
		Addr:     getEnv("REDIS_ADDR", "localhost:6379"),
		Password: getEnv("REDIS_PASSWORD", ""),
		DB:       db,
	})

	ctx := context.Background()

	_, err := rdb.Ping(ctx).Result()
	if err != nil {
		return nil, fmt.Errorf("failed to connect to redis: %w", err)
	}

	return &Client{
		rdb: rdb,
		ctx: ctx,
	}, nil
}

func (c *Client) StorePaddleData(metric *models.PaddleMetric) (bool, error) {
	key := fmt.Sprintf("paddle:latest:%s", metric.AthleteID)
	historyKey := fmt.Sprintf("paddle:history:%s", metric.AthleteID)
	channel := "paddle_updates"

	data, err := json.Marshal(metric)
	if err != nil {
		return false, fmt.Errorf("failed to marshal metric: %w", err)
	}

	result, err := storePaddleScript.Run(
		c.ctx,
		c.rdb,
		[]string{key, historyKey, channel},
		string(data),
		metric.Timestamp,
		metric.Sequence,
		metric.AthleteID,
	).Result()

	if err != nil {
		return false, fmt.Errorf("failed to execute redis script: %w", err)
	}

	stored := result.(int64) == 1
	return stored, nil
}

func (c *Client) GetLatestTimestamp(athleteID string) (int64, uint64, error) {
	key := fmt.Sprintf("paddle:latest:%s", athleteID)
	data, err := c.rdb.Get(c.ctx, key).Result()
	if err == redis.Nil {
		return 0, 0, nil
	}
	if err != nil {
		return 0, 0, err
	}

	var metric models.PaddleMetric
	if err := json.Unmarshal([]byte(data), &metric); err != nil {
		return 0, 0, err
	}

	return metric.Timestamp, metric.Sequence, nil
}

func (c *Client) GetLatest(athleteID string) (*models.PaddleMetric, error) {
	key := fmt.Sprintf("paddle:latest:%s", athleteID)
	data, err := c.rdb.Get(c.ctx, key).Result()
	if err != nil {
		return nil, err
	}

	var metric models.PaddleMetric
	if err := json.Unmarshal([]byte(data), &metric); err != nil {
		return nil, err
	}

	return &metric, nil
}

func (c *Client) GetNextSequence(athleteID string) (uint64, error) {
	key := fmt.Sprintf("paddle:sequence:%s", athleteID)
	seq, err := c.rdb.Incr(c.ctx, key).Result()
	if err != nil {
		return 0, err
	}
	return uint64(seq), nil
}

func (c *Client) Subscribe() *redis.PubSub {
	return c.rdb.Subscribe(c.ctx, "paddle_updates")
}

func (c *Client) Close() error {
	return c.rdb.Close()
}

func getEnv(key, defaultValue string) string {
	value := os.Getenv(key)
	if value == "" {
		return defaultValue
	}
	return value
}

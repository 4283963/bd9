package gateway

import (
	"encoding/json"
	"log"
	"net/http"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"github.com/labstack/echo/v4"
	"kayak-gateway/internal/models"
	"kayak-gateway/pkg/redis"
)

const (
	accidentZeroFreqDuration = 10 * time.Second
	accidentHighForceThreshold = 80.0
	accidentMinHighForceDuration = 3 * time.Second
)

type athleteAccidentState struct {
	firstZeroFreqTime time.Time
	lastZeroFreqTime  time.Time
	firstHighForceTime time.Time
	highForceCount    int
	isAccident        bool
	accidentStartTime time.Time
	mu                sync.Mutex
}

type Handler struct {
	redisClient      *redis.Client
	hub              *Hub
	upgrader         websocket.Upgrader
	accidentStates   map[string]*athleteAccidentState
	accidentMu       sync.RWMutex
}

func NewHandler(redisClient *redis.Client, hub *Hub) *Handler {
	return &Handler{
		redisClient:    redisClient,
		hub:            hub,
		accidentStates: make(map[string]*athleteAccidentState),
		upgrader: websocket.Upgrader{
			ReadBufferSize:  1024,
			WriteBufferSize: 1024,
			CheckOrigin: func(r *http.Request) bool {
				return true
			},
		},
	}
}

func (h *Handler) getOrCreateAccidentState(athleteID string) *athleteAccidentState {
	h.accidentMu.RLock()
	state, exists := h.accidentStates[athleteID]
	h.accidentMu.RUnlock()

	if exists {
		return state
	}

	h.accidentMu.Lock()
	defer h.accidentMu.Unlock()

	state, exists = h.accidentStates[athleteID]
	if exists {
		return state
	}

	state = &athleteAccidentState{}
	h.accidentStates[athleteID] = state
	return state
}

func (h *Handler) detectLineJam(data *models.PaddleData) (bool, *models.WSEvent) {
	state := h.getOrCreateAccidentState(data.AthleteID)
	state.mu.Lock()
	defer state.mu.Unlock()

	now := time.Now()
	avgForce := (data.LeftForce + data.RightForce) / 2.0
	isZeroFreq := data.Frequency < 0.1
	isHighForce := avgForce > accidentHighForceThreshold

	if isZeroFreq {
		if state.firstZeroFreqTime.IsZero() {
			state.firstZeroFreqTime = now
		}
		state.lastZeroFreqTime = now

		if isHighForce {
			if state.firstHighForceTime.IsZero() {
				state.firstHighForceTime = now
			}
			state.highForceCount++

			zeroFreqDuration := now.Sub(state.firstZeroFreqTime)
			highForceDuration := now.Sub(state.firstHighForceTime)

			if zeroFreqDuration >= accidentZeroFreqDuration &&
				highForceDuration >= accidentMinHighForceDuration &&
				state.highForceCount >= 5 {

				if !state.isAccident {
					state.isAccident = true
					state.accidentStartTime = now

					log.Printf("🚨 ACCIDENT DETECTED for %s: line jam! zero_freq=%.1fs high_force=%.1fs",
						data.AthleteID,
						zeroFreqDuration.Seconds(),
						highForceDuration.Seconds())

					event := models.NewAccidentEvent(
						data.AthleteID,
						models.AccidentTypeLineJam,
						"设备卡死！请求救援！桨频为零但拉力异常偏高",
						data.LeftForce,
						data.RightForce,
						data.Frequency,
						zeroFreqDuration.Seconds(),
					)
					return true, event
				}
			}
		} else {
			state.firstHighForceTime = time.Time{}
			state.highForceCount = 0
		}
	} else {
		state.firstZeroFreqTime = time.Time{}
		state.lastZeroFreqTime = time.Time{}
		state.firstHighForceTime = time.Time{}
		state.highForceCount = 0

		if state.isAccident {
			state.isAccident = false
			log.Printf("✅ ACCIDENT RESOLVED for %s: frequency restored to %.2fHz",
				data.AthleteID, data.Frequency)
			return false, models.NewAccidentEndEvent(data.AthleteID)
		}
	}

	return false, nil
}

func (h *Handler) ResetAccident(athleteID string) {
	state := h.getOrCreateAccidentState(athleteID)
	state.mu.Lock()
	defer state.mu.Unlock()

	if state.isAccident {
		state.isAccident = false
		state.firstZeroFreqTime = time.Time{}
		state.firstHighForceTime = time.Time{}
		state.highForceCount = 0
		h.hub.BroadcastEvent(models.NewAccidentEndEvent(athleteID))
	}
}

func (h *Handler) HandleTriggerAccident(c echo.Context) error {
	athleteID := c.Param("athleteId")
	if athleteID == "" {
		athleteID = "default"
	}

	state := h.getOrCreateAccidentState(athleteID)
	state.mu.Lock()

	if state.isAccident {
		state.mu.Unlock()
		return c.JSON(http.StatusOK, map[string]interface{}{
			"status":  "already_accident",
			"message": "athlete already in accident state",
			"success": "true",
		})
	}

	state.isAccident = true
	state.accidentStartTime = time.Now()
	state.mu.Unlock()

	event := models.NewAccidentEvent(
		athleteID,
		models.AccidentTypeLineJam,
		"手动测试：设备卡死！请求救援！",
		150.0,
		160.0,
		0.0,
		10.0,
	)

	h.hub.BroadcastEvent(event)

	log.Printf("🧪 MANUAL ACCIDENT TRIGGERED for %s", athleteID)

	return c.JSON(http.StatusOK, map[string]interface{}{
		"status":   "ok",
		"message":  "accident triggered manually",
		"event":    event,
		"success":  "true",
	})
}

func (h *Handler) HandleResolveAccident(c echo.Context) error {
	athleteID := c.Param("athleteId")
	if athleteID == "" {
		athleteID = "default"
	}

	h.ResetAccident(athleteID)

	log.Printf("🧪 MANUAL ACCIDENT RESOLVED for %s", athleteID)

	return c.JSON(http.StatusOK, map[string]interface{}{
		"status":   "ok",
		"message":  "accident resolved manually",
		"success":  "true",
	})
}

func (h *Handler) HandlePaddleData(c echo.Context) error {
	var data models.PaddleData
	if err := c.Bind(&data); err != nil {
		log.Printf("bind error: %v", err)
		return c.JSON(http.StatusBadRequest, map[string]string{
			"error":   "invalid request body",
			"code":    "INVALID_BODY",
			"success": "false",
		})
	}

	if data.AthleteID == "" {
		data.AthleteID = "default"
	}

	if data.Timestamp == 0 {
		data.Timestamp = time.Now().UnixMilli()
	}

	if err := data.Validate(); err != nil {
		log.Printf("validation error for %s: %v", data.AthleteID, err)
		return c.JSON(http.StatusBadRequest, map[string]string{
			"error":   err.Error(),
			"code":    "VALIDATION_ERROR",
			"success": "false",
		})
	}

	accidentTriggered, accidentEvent := h.detectLineJam(&data)
	if accidentEvent != nil {
		h.hub.BroadcastEvent(accidentEvent)
	}

	latestTimestamp, _, err := h.redisClient.GetLatestTimestamp(data.AthleteID)
	if err != nil {
		log.Printf("get latest timestamp error: %v", err)
	}

	if latestTimestamp > 0 && data.Timestamp < latestTimestamp {
		log.Printf("dropping stale data for %s: %d < %d", data.AthleteID, data.Timestamp, latestTimestamp)
		return c.JSON(http.StatusOK, map[string]interface{}{
			"status":          "skipped",
			"reason":          "stale_data",
			"message":         "data timestamp older than latest",
			"accident_status": accidentTriggered,
			"success":         "true",
		})
	}

	sequence, err := h.redisClient.GetNextSequence(data.AthleteID)
	if err != nil {
		log.Printf("get sequence error: %v", err)
		sequence = uint64(time.Now().UnixNano())
	}

	metric := data.ToMetric(sequence)

	stored, err := h.redisClient.StorePaddleData(metric)
	if err != nil {
		log.Printf("failed to store paddle data: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{
			"error":   "failed to store data",
			"code":    "STORE_ERROR",
			"success": "false",
		})
	}

	if !stored {
		return c.JSON(http.StatusOK, map[string]interface{}{
			"status":          "skipped",
			"reason":          "out_of_order",
			"message":         "data was out of order, skipped",
			"accident_status": accidentTriggered,
			"success":         "true",
		})
	}

	h.hub.BroadcastMetric(metric)

	return c.JSON(http.StatusOK, map[string]interface{}{
		"status":          "ok",
		"metric":          metric,
		"stored":          stored,
		"accident_status": accidentTriggered,
		"success":         "true",
	})
}

func (h *Handler) HandleWebSocket(c echo.Context) error {
	conn, err := h.upgrader.Upgrade(c.Response(), c.Request(), nil)
	if err != nil {
		log.Printf("websocket upgrade error: %v", err)
		return err
	}

	h.hub.register <- conn

	go func() {
		defer func() {
			h.hub.unregister <- conn
		}()

		for {
			_, _, err := conn.ReadMessage()
			if err != nil {
				if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
					log.Printf("websocket read error: %v", err)
				}
				break
			}
		}
	}()

	return nil
}

func (h *Handler) GetLatestData(c echo.Context) error {
	athleteID := c.Param("athleteId")
	if athleteID == "" {
		athleteID = "default"
	}

	metric, err := h.redisClient.GetLatest(athleteID)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "no data found"})
	}

	return c.JSON(http.StatusOK, metric)
}

func (h *Handler) HealthCheck(c echo.Context) error {
	return c.JSON(http.StatusOK, map[string]string{"status": "ok"})
}

func (h *Handler) StartRedisSubscriber() {
	pubsub := h.redisClient.Subscribe()
	ch := pubsub.Channel()

	log.Println("redis subscriber started")

	for msg := range ch {
		var metric models.PaddleMetric
		if err := json.Unmarshal([]byte(msg.Payload), &metric); err != nil {
			log.Printf("unmarshal redis message error: %v", err)
			continue
		}
		h.hub.BroadcastRaw([]byte(msg.Payload))
	}
}

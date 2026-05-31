package gateway

import (
	"encoding/json"
	"log"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"kayak-gateway/internal/models"
)

type athleteState struct {
	lastTimestamp int64
	lastSequence  uint64
	lastDataTime  time.Time
}

type Hub struct {
	clients    map[*websocket.Conn]bool
	broadcast  chan []byte
	register   chan *websocket.Conn
	unregister chan *websocket.Conn
	mu         sync.RWMutex

	athleteStates map[string]*athleteState
	stateMu       sync.RWMutex

	rateLimiter map[string]time.Time
	rateMu      sync.Mutex
}

func NewHub() *Hub {
	return &Hub{
		clients:       make(map[*websocket.Conn]bool),
		broadcast:     make(chan []byte, 512),
		register:      make(chan *websocket.Conn),
		unregister:    make(chan *websocket.Conn),
		athleteStates: make(map[string]*athleteState),
		rateLimiter:   make(map[string]time.Time),
	}
}

func (h *Hub) Run() {
	cleanupTicker := time.NewTicker(5 * time.Minute)
	defer cleanupTicker.Stop()

	for {
		select {
		case client := <-h.register:
			h.mu.Lock()
			h.clients[client] = true
			h.mu.Unlock()
			log.Printf("client connected. total: %d", len(h.clients))

		case client := <-h.unregister:
			h.mu.Lock()
			if _, ok := h.clients[client]; ok {
				delete(h.clients, client)
				client.Close()
			}
			h.mu.Unlock()
			log.Printf("client disconnected. total: %d", len(h.clients))

		case message := <-h.broadcast:
			h.mu.RLock()
			for client := range h.clients {
				err := client.WriteMessage(websocket.TextMessage, message)
				if err != nil {
					log.Printf("websocket write error: %v", err)
					h.mu.RUnlock()
					h.unregister <- client
					h.mu.RLock()
				}
			}
			h.mu.RUnlock()

		case <-cleanupTicker.C:
			h.cleanupOldStates()
		}
	}
}

func (h *Hub) ShouldSend(athleteID string, timestamp int64, sequence uint64) bool {
	h.stateMu.Lock()
	defer h.stateMu.Unlock()

	state, exists := h.athleteStates[athleteID]
	if !exists {
		h.athleteStates[athleteID] = &athleteState{
			lastTimestamp: timestamp,
			lastSequence:  sequence,
			lastDataTime:  time.Now(),
		}
		return true
	}

	if timestamp < state.lastTimestamp {
		log.Printf("dropping out-of-order data for %s: timestamp %d < %d", athleteID, timestamp, state.lastTimestamp)
		return false
	}

	if sequence > 0 && sequence <= state.lastSequence {
		log.Printf("dropping out-of-order data for %s: sequence %d <= %d", athleteID, sequence, state.lastSequence)
		return false
	}

	now := time.Now()
	minInterval := time.Millisecond * 100
	if now.Sub(state.lastDataTime) < minInterval {
		return false
	}

	state.lastTimestamp = timestamp
	state.lastSequence = sequence
	state.lastDataTime = now

	return true
}

func (h *Hub) CheckRateLimit(athleteID string) bool {
	h.rateMu.Lock()
	defer h.rateMu.Unlock()

	now := time.Now()
	lastSend, exists := h.rateLimiter[athleteID]

	maxRate := time.Millisecond * 100
	if exists && now.Sub(lastSend) < maxRate {
		return false
	}

	h.rateLimiter[athleteID] = now
	return true
}

func (h *Hub) cleanupOldStates() {
	h.stateMu.Lock()
	defer h.stateMu.Unlock()

	now := time.Now()
	expireTime := 10 * time.Minute

	for id, state := range h.athleteStates {
		if now.Sub(state.lastDataTime) > expireTime {
			delete(h.athleteStates, id)
		}
	}
}

func (h *Hub) BroadcastMetric(metric *models.PaddleMetric) {
	if !h.ShouldSend(metric.AthleteID, metric.Timestamp, metric.Sequence) {
		return
	}

	if !h.CheckRateLimit(metric.AthleteID) {
		return
	}

	data, err := json.Marshal(metric)
	if err != nil {
		log.Printf("marshal error: %v", err)
		return
	}

	h.broadcast <- data
}

func (h *Hub) BroadcastRaw(data []byte) {
	var metric models.PaddleMetric
	if err := json.Unmarshal(data, &metric); err != nil {
		h.broadcast <- data
		return
	}

	if !h.ShouldSend(metric.AthleteID, metric.Timestamp, metric.Sequence) {
		return
	}

	if !h.CheckRateLimit(metric.AthleteID) {
		return
	}

	h.broadcast <- data
}

func (h *Hub) BroadcastEvent(event *models.WSEvent) {
	data, err := json.Marshal(event)
	if err != nil {
		log.Printf("marshal event error: %v", err)
		return
	}

	log.Printf("broadcasting event: type=%s athlete=%s", event.Type, event.AthleteID)
	h.broadcast <- data
}

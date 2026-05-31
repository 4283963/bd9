package models

import (
	"errors"
	"time"
)

type PaddleData struct {
	LeftForce  float64   `json:"left_force"`
	RightForce float64   `json:"right_force"`
	Frequency  float64   `json:"frequency"`
	Timestamp  int64     `json:"timestamp"`
	AthleteID  string    `json:"athlete_id"`
}

type PaddleMetric struct {
	LeftForce        float64 `json:"left_force"`
	RightForce       float64 `json:"right_force"`
	Frequency        float64 `json:"frequency"`
	AverageForce     float64 `json:"average_force"`
	ForceBalance     float64 `json:"force_balance"`
	Velocity         float64 `json:"velocity"`
	AngularVelocity  float64 `json:"angular_velocity"`
	WaterResistance  float64 `json:"water_resistance"`
	Timestamp        int64   `json:"timestamp"`
	Sequence         uint64  `json:"sequence"`
	AthleteID        string  `json:"athlete_id"`
}

var (
	ErrInvalidForce      = errors.New("force value out of valid range")
	ErrInvalidFrequency  = errors.New("frequency out of valid range")
	ErrExpiredData       = errors.New("data is expired, timestamp too old")
	ErrFromFuture        = errors.New("data timestamp is from future")
)

const (
	EventTypeMetric       = "metric"
	EventTypeAccident     = "accident"
	EventTypeAccidentEnd  = "accident_end"

	AccidentTypeLineJam    = "line_jam"
	AccidentTypeSensorFail = "sensor_failure"
)

type WSEvent struct {
	Type       string      `json:"type"`
	Timestamp  int64       `json:"timestamp"`
	AthleteID  string      `json:"athlete_id"`
	Data       interface{} `json:"data"`
}

type AccidentData struct {
	AccidentType string  `json:"accident_type"`
	Message      string  `json:"message"`
	LeftForce    float64 `json:"left_force"`
	RightForce   float64 `json:"right_force"`
	Frequency    float64 `json:"frequency"`
	Duration     float64 `json:"duration_seconds"`
}

func NewMetricEvent(metric *PaddleMetric) *WSEvent {
	return &WSEvent{
		Type:      EventTypeMetric,
		Timestamp: metric.Timestamp,
		AthleteID: metric.AthleteID,
		Data:      metric,
	}
}

func NewAccidentEvent(athleteID string, accidentType string, message string, leftForce, rightForce, frequency float64, duration float64) *WSEvent {
	return &WSEvent{
		Type:      EventTypeAccident,
		Timestamp: time.Now().UnixMilli(),
		AthleteID: athleteID,
		Data: AccidentData{
			AccidentType: accidentType,
			Message:      message,
			LeftForce:    leftForce,
			RightForce:   rightForce,
			Frequency:    frequency,
			Duration:     duration,
		},
	}
}

func NewAccidentEndEvent(athleteID string) *WSEvent {
	return &WSEvent{
		Type:      EventTypeAccidentEnd,
		Timestamp: time.Now().UnixMilli(),
		AthleteID: athleteID,
		Data:      map[string]interface{}{"message": "accident resolved"},
	}
}

func (p *PaddleData) Validate() error {
	if p.LeftForce < 0 || p.LeftForce > 500 {
		return ErrInvalidForce
	}
	if p.RightForce < 0 || p.RightForce > 500 {
		return ErrInvalidForce
	}
	if p.Frequency < 0 || p.Frequency > 20 {
		return ErrInvalidFrequency
	}

	now := time.Now().UnixMilli()
	if p.Timestamp == 0 {
		p.Timestamp = now
	}

	if p.Timestamp < now-30000 {
		return ErrExpiredData
	}
	if p.Timestamp > now+5000 {
		return ErrFromFuture
	}

	return nil
}

func (p *PaddleData) ToMetric(sequence uint64) *PaddleMetric {
	avgForce := (p.LeftForce + p.RightForce) / 2.0
	forceDiff := p.RightForce - p.LeftForce
	forceBalance := 1.0 - (abs(forceDiff) / max(p.LeftForce, p.RightForce, 1.0))

	velocity := avgForce * 0.15
	angularVelocity := forceDiff * 0.08

	waterResistance := calculateWaterResistance(velocity, abs(angularVelocity))

	return &PaddleMetric{
		LeftForce:       p.LeftForce,
		RightForce:      p.RightForce,
		Frequency:       p.Frequency,
		AverageForce:    avgForce,
		ForceBalance:    forceBalance,
		Velocity:        velocity,
		AngularVelocity: angularVelocity,
		WaterResistance: waterResistance,
		Timestamp:       p.Timestamp,
		Sequence:        sequence,
		AthleteID:       p.AthleteID,
	}
}

func calculateWaterResistance(velocity, angularVelocity float64) float64 {
	linearDrag := 0.5 * 1000.0 * velocity * velocity * 0.05
	angularDrag := 0.5 * 1000.0 * angularVelocity * angularVelocity * 0.02
	return linearDrag + angularDrag
}

func abs(x float64) float64 {
	if x < 0 {
		return -x
	}
	return x
}

func max(a, b, c float64) float64 {
	m := a
	if b > m {
		m = b
	}
	if c > m {
		m = c
	}
	return m
}

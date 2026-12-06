package domain

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/mescherbulp/pet-productivity/internal/repository/postgres"
)

type PomodoroSession struct {
	ID              uuid.UUID `json:"id"`
	UserID          uuid.UUID `json:"-"`
	TaskDescription string    `json:"task_description"`
	DurationMinutes int32     `json:"duration_minutes"`
	CompletedAt     time.Time `json:"completed_at"`
}

type PomodoroTodayStats struct {
	TotalMinutes  int32 `json:"total_minutes_today"`
	TotalSessions int32 `json:"total_sessions_today"`
}

type PomodoroRepository interface {
	CreatePomodoroSession(ctx context.Context, arg postgres.CreatePomodoroSessionParams) (postgres.PomodoroSession, error)
	GetTodayPomodoroStats(ctx context.Context, arg postgres.GetTodayPomodoroStatsParams) (postgres.GetTodayPomodoroStatsRow, error)
}

type PomodoroUseCase interface {
	SaveSession(ctx context.Context, userID uuid.UUID, desc string, duration int32) (*PomodoroSession, error)
	GetTodayStats(ctx context.Context, userID uuid.UUID, timezone string) (*PomodoroTodayStats, error)
}

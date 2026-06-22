package domain

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/mescherbulp/pet-productivity/internal/repository/postgres"
)

type Habit struct {
	ID        uuid.UUID `json:"id"`
	Title     string    `json:"title"`
	Points    int32     `json:"points"`
	CreatedAt time.Time `json:"created_at"`
}

type HabitHeatmapDatapoint struct {
	Date  string `json:"date"` // YYYY-MM-DD
	Count int32  `json:"count"`
}

// Эту структуру мы будем отдавать на фронтенд (Привычка + массив дат, когда она выполнена)
type HabitWithLogs struct {
	Habit
	CompletedDates []string `json:"completed_dates"` // Формат "YYYY-MM-DD"
}

type HabitRepository interface {
	CreateHabit(ctx context.Context, arg postgres.CreateHabitParams) (postgres.Habit, error)
	ListHabits(ctx context.Context, userID uuid.UUID) ([]postgres.Habit, error)
	LogHabit(ctx context.Context, arg postgres.LogHabitParams) error
	UnlogHabit(ctx context.Context, arg postgres.UnlogHabitParams) error
	GetHabitLogs(ctx context.Context, arg postgres.GetHabitLogsParams) ([]postgres.GetHabitLogsRow, error)
	GetHabitHeatmap(ctx context.Context, userID uuid.UUID) ([]postgres.GetHabitHeatmapRow, error)
	UpdateHabit(ctx context.Context, arg postgres.UpdateHabitParams) error
	DeleteHabit(ctx context.Context, arg postgres.DeleteHabitParams) error
}

type HabitUseCase interface {
	CreateHabit(ctx context.Context, userID uuid.UUID, title string, points int32) (*Habit, error)
	// Toggle - переключает статус выполнения привычки (если не было - ставит, если было - убирает)
	ToggleHabitLog(ctx context.Context, userID, habitID uuid.UUID, date time.Time, isCompleted bool) error
	// Возвращает список привычек вместе с историей выполнения за указанный период
	GetHabitsWithLogs(ctx context.Context, userID uuid.UUID, startDate, endDate time.Time) ([]HabitWithLogs, error)
	GetHabitHeatmap(ctx context.Context, userID uuid.UUID) ([]HabitHeatmapDatapoint, error)
	// удаление привычки
	UpdateHabit(ctx context.Context, userID, habitID uuid.UUID, title string) error
	DeleteHabit(ctx context.Context, userID, habitID uuid.UUID) error
}

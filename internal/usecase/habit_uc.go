package usecase

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/mescherbulp/pet-productivity/internal/domain"
	"github.com/mescherbulp/pet-productivity/internal/repository/postgres"
)

type habitUseCase struct {
	repo domain.HabitRepository
}

func NewHabitUseCase(repo domain.HabitRepository) domain.HabitUseCase {
	return &habitUseCase{repo: repo}
}

func (u *habitUseCase) CreateHabit(ctx context.Context, userID uuid.UUID, title string, points int32) (*domain.Habit, error) {
	pgHabit, err := u.repo.CreateHabit(ctx, postgres.CreateHabitParams{
		UserID: userID,
		Title:  title,
		Points: pgtype.Int4{Int32: points, Valid: true},
	})
	if err != nil {
		return nil, err
	}

	return &domain.Habit{
		ID:        pgHabit.ID,
		Title:     pgHabit.Title,
		Points:    pgHabit.Points.Int32,
		CreatedAt: pgHabit.CreatedAt.Time,
	}, nil
}

func (u *habitUseCase) ToggleHabitLog(ctx context.Context, userID, habitID uuid.UUID, date time.Time, isCompleted bool) error {
	// Сбрасываем время у даты (оставляем только год, месяц, день) чтобы избежать проблем с часовыми поясами
	cleanDate := time.Date(date.Year(), date.Month(), date.Day(), 0, 0, 0, 0, time.UTC)

	if isCompleted {
		return u.repo.LogHabit(ctx, postgres.LogHabitParams{
			HabitID:       habitID,
			UserID:        userID,
			CompletedDate: cleanDate,
		})
	} else {
		return u.repo.UnlogHabit(ctx, postgres.UnlogHabitParams{
			HabitID:       habitID,
			UserID:        userID,
			CompletedDate: cleanDate,
		})
	}
}

func (u *habitUseCase) GetHabitsWithLogs(ctx context.Context, userID uuid.UUID, startDate, endDate time.Time) ([]domain.HabitWithLogs, error) {
	// 1. Получаем все привычки юзера
	pgHabits, err := u.repo.ListHabits(ctx, userID)
	if err != nil {
		return nil, err
	}

	// 2. Получаем все отметки за период
	pgLogs, err := u.repo.GetHabitLogs(ctx, postgres.GetHabitLogsParams{
		UserID:          userID,
		CompletedDate:   startDate,
		CompletedDate_2: endDate,
	})
	if err != nil {
		return nil, err
	}

	// 3. Группируем отметки по ID привычки для быстрого поиска
	logsMap := make(map[uuid.UUID][]string)
	for _, log := range pgLogs {
		dateStr := log.CompletedDate.Format("2006-01-02") // Переводим в строку вида YYYY-MM-DD
		logsMap[log.HabitID] = append(logsMap[log.HabitID], dateStr)
	}

	// 4. Собираем итоговый результат
	var result []domain.HabitWithLogs
	for _, h := range pgHabits {
		result = append(result, domain.HabitWithLogs{
			Habit: domain.Habit{
				ID:        h.ID,
				Title:     h.Title,
				Points:    h.Points.Int32,
				CreatedAt: h.CreatedAt.Time,
			},
			CompletedDates: logsMap[h.ID], // Массив дат или nil
		})
	}

	return result, nil
}

func (u *habitUseCase) GetHabitHeatmap(ctx context.Context, userID uuid.UUID) ([]domain.HabitHeatmapDatapoint, error) {
	rows, err := u.repo.GetHabitHeatmap(ctx, userID)
	if err != nil {
		return nil, err
	}

	result := make([]domain.HabitHeatmapDatapoint, len(rows))
	for i, row := range rows {
		result[i] = domain.HabitHeatmapDatapoint{
			Date:  row.CompletedDate.Format("2006-01-02"),
			Count: row.Count,
		}
	}

	return result, nil
}

func (u *habitUseCase) UpdateHabit(ctx context.Context, userID, habitID uuid.UUID, title string) error {
	return u.repo.UpdateHabit(ctx, postgres.UpdateHabitParams{
		ID:     habitID,
		UserID: userID,
		Title:  title,
	})
}

func (u *habitUseCase) DeleteHabit(ctx context.Context, userID, habitID uuid.UUID) error {
	return u.repo.DeleteHabit(ctx, postgres.DeleteHabitParams{
		ID:     habitID,
		UserID: userID,
	})
}
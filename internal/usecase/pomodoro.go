package usecase

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/mescherbulp/pet-productivity/internal/domain"
	"github.com/mescherbulp/pet-productivity/internal/repository/postgres"
)

type pomodoroUseCase struct {
	repo domain.PomodoroRepository
}

func NewPomodoroUseCase(repo domain.PomodoroRepository) domain.PomodoroUseCase {
	return &pomodoroUseCase{repo: repo}
}

func (u *pomodoroUseCase) SaveSession(ctx context.Context, userID uuid.UUID, desc string, duration int32) (*domain.PomodoroSession, error) {
	// Если описание не передали, кладем NULL в базу
	pgDesc := pgtype.Text{String: desc, Valid: desc != ""}

	pgSession, err := u.repo.CreatePomodoroSession(ctx, postgres.CreatePomodoroSessionParams{
		UserID:          userID,
		TaskDescription: pgDesc,
		DurationMinutes: duration,
	})
	if err != nil {
		return nil, err
	}

	return &domain.PomodoroSession{
		ID:              pgSession.ID,
		TaskDescription: pgSession.TaskDescription.String,
		DurationMinutes: pgSession.DurationMinutes,
		CompletedAt:     pgSession.CompletedAt.Time,
	}, nil
}

func (u *pomodoroUseCase) GetTodayStats(ctx context.Context, userID uuid.UUID) (int32, error) {
	minutes, err := u.repo.GetTodayPomodoroMinutes(ctx, userID)
	if err != nil {
		return 0, err
	}
	return minutes, nil
}
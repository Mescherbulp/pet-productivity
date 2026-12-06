package http

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"github.com/mescherbulp/pet-productivity/internal/delivery/http/middleware"
	"github.com/mescherbulp/pet-productivity/internal/domain"
)

type PomodoroHandler struct {
	uc domain.PomodoroUseCase
}

func NewPomodoroHandler(uc domain.PomodoroUseCase) *PomodoroHandler {
	return &PomodoroHandler{uc: uc}
}

func (h *PomodoroHandler) RegisterRoutes(r chi.Router) {
	r.Post("/finish", h.FinishSession)
	r.Get("/today", h.GetTodayStats)
}

type finishSessionReq struct {
	TaskDescription string `json:"task_description"`
	DurationMinutes int32  `json:"duration_minutes"`
}

func (h *PomodoroHandler) FinishSession(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(uuid.UUID)

	var req finishSessionReq
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid body", http.StatusBadRequest)
		return
	}

	session, err := h.uc.SaveSession(r.Context(), userID, req.TaskDescription, req.DurationMinutes)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(session)
}

func (h *PomodoroHandler) GetTodayStats(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(uuid.UUID)

	// Фронтенд присылает свою IANA-зону (например Europe/Moscow), чтобы "сегодня"
	// считалось по локальному времени пользователя, а не по времени сервера.
	timezone := r.URL.Query().Get("tz")
	if timezone == "" {
		timezone = "UTC"
	}
	if _, err := time.LoadLocation(timezone); err != nil {
		http.Error(w, "Invalid timezone", http.StatusBadRequest)
		return
	}

	stats, err := h.uc.GetTodayStats(r.Context(), userID, timezone)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(stats)
}

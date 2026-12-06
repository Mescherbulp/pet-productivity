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

type HabitHandler struct {
	uc domain.HabitUseCase
}

func NewHabitHandler(uc domain.HabitUseCase) *HabitHandler {
	return &HabitHandler{uc: uc}
}

func (h *HabitHandler) RegisterRoutes(r chi.Router) {
	r.Get("/", h.GetHabits)
	r.Get("/heatmap", h.GetHabitHeatmap)
	r.Post("/", h.CreateHabit)
	r.Post("/{id}/toggle", h.ToggleHabit) // {id} - это параметр в URL
	r.Put("/{id}", h.UpdateHabit)
	r.Delete("/{id}", h.DeleteHabit)
}

func (h *HabitHandler) GetHabitHeatmap(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(uuid.UUID)

	heatmap, err := h.uc.GetHabitHeatmap(r.Context(), userID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	if heatmap == nil {
		heatmap = []domain.HabitHeatmapDatapoint{}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(heatmap)
}

type createHabitReq struct {
	Title  string `json:"title"`
	Points int32  `json:"points"`
}

func (h *HabitHandler) CreateHabit(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(uuid.UUID)

	var req createHabitReq
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid body", http.StatusBadRequest)
		return
	}

	habit, err := h.uc.CreateHabit(r.Context(), userID, req.Title, req.Points)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(habit)
}

func (h *HabitHandler) GetHabits(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(uuid.UUID)

	// Для MVP захардкодим выборку за последние 14 дней (этого хватит для красивой сетки).
	// Важно брать границы по датам (00:00 UTC), иначе отметка ровно 14 дней назад отсекается временем суток.
	now := time.Now().UTC()
	endDate := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	startDate := endDate.AddDate(0, 0, -13)

	habits, err := h.uc.GetHabitsWithLogs(r.Context(), userID, startDate, endDate)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	// Если привычек нет, возвращаем пустой массив вместо null
	if habits == nil {
		habits = []domain.HabitWithLogs{}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(habits)
}

type toggleHabitReq struct {
	Date        string `json:"date"` // Ожидаем дату в формате "2006-01-02" (YYYY-MM-DD)
	IsCompleted bool   `json:"is_completed"`
}

func (h *HabitHandler) ToggleHabit(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(uuid.UUID)

	// Достаем ID привычки из URL (например /api/habits/123e4567-e89b-12d3-a456-426614174000/toggle)
	habitIDStr := chi.URLParam(r, "id")
	habitID, err := uuid.Parse(habitIDStr)
	if err != nil {
		http.Error(w, "Invalid habit ID", http.StatusBadRequest)
		return
	}

	var req toggleHabitReq
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid body", http.StatusBadRequest)
		return
	}

	// Парсим строку даты в объект time.Time
	date, err := time.Parse("2006-01-02", req.Date)
	if err != nil {
		http.Error(w, "Invalid date format, expected YYYY-MM-DD", http.StatusBadRequest)
		return
	}

	err = h.uc.ToggleHabitLog(r.Context(), userID, habitID, date, req.IsCompleted)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]string{"status": "success"})
}

type updateHabitReq struct {
	Title string `json:"title"`
}

func (h *HabitHandler) UpdateHabit(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(uuid.UUID)

	habitIDStr := chi.URLParam(r, "id")
	habitID, err := uuid.Parse(habitIDStr)
	if err != nil {
		http.Error(w, "Invalid habit ID", http.StatusBadRequest)
		return
	}

	var req updateHabitReq
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid body", http.StatusBadRequest)
		return
	}

	err = h.uc.UpdateHabit(r.Context(), userID, habitID, req.Title)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.WriteHeader(http.StatusOK)
}

func (h *HabitHandler) DeleteHabit(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(uuid.UUID)

	habitIDStr := chi.URLParam(r, "id")
	habitID, err := uuid.Parse(habitIDStr)
	if err != nil {
		http.Error(w, "Invalid habit ID", http.StatusBadRequest)
		return
	}

	err = h.uc.DeleteHabit(r.Context(), userID, habitID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.WriteHeader(http.StatusOK)
}

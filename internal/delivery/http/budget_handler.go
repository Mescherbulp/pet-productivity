package http

import (
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"github.com/mescherbulp/pet-productivity/internal/delivery/http/middleware"
	"github.com/mescherbulp/pet-productivity/internal/domain"
)

type BudgetHandler struct {
	uc domain.BudgetUseCase
}

func NewBudgetHandler(uc domain.BudgetUseCase) *BudgetHandler {
	return &BudgetHandler{uc: uc}
}

func (h *BudgetHandler) RegisterRoutes(r chi.Router) {
	r.Get("/budgets", h.GetBudgets)
	r.Put("/budgets", h.SetBudget)
	r.Delete("/budgets/{id}", h.DeleteBudget)
}

// Возвращает начало и конец месяца с учётом таймзоны пользователя.
func monthBounds(r *http.Request) (time.Time, time.Time, error) {
	timezone := r.URL.Query().Get("tz")
	if timezone == "" {
		timezone = "UTC"
	}
	location, err := time.LoadLocation(timezone)
	if err != nil {
		return time.Time{}, time.Time{}, err
	}

	now := time.Now().In(location)
	monthStart := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, location)

	if rawMonth := r.URL.Query().Get("month"); rawMonth != "" {
		parsed, err := time.ParseInLocation("2006-01", rawMonth, location)
		if err != nil {
			return time.Time{}, time.Time{}, err
		}
		monthStart = parsed
	}

	return monthStart, monthStart.AddDate(0, 1, 0), nil
}

func (h *BudgetHandler) GetBudgets(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(uuid.UUID)

	monthStart, monthEnd, err := monthBounds(r)
	if err != nil {
		http.Error(w, "Invalid timezone or month", http.StatusBadRequest)
		return
	}

	budgets, err := h.uc.GetBudgets(r.Context(), userID, monthStart, monthEnd)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	if budgets == nil {
		budgets = []domain.Budget{}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(budgets)
}

type setBudgetRequest struct {
	Tag          string  `json:"tag"`
	MonthlyLimit float64 `json:"monthly_limit"`
}

func (h *BudgetHandler) SetBudget(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(uuid.UUID)

	var req setBudgetRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}

	budget, err := h.uc.SetBudget(r.Context(), userID, req.Tag, req.MonthlyLimit)
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrBudgetTagRequired),
			errors.Is(err, domain.ErrBudgetLimit),
			errors.Is(err, domain.ErrBudgetTagNotFound):
			http.Error(w, err.Error(), http.StatusBadRequest)
		default:
			http.Error(w, err.Error(), http.StatusInternalServerError)
		}
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(budget)
}

func (h *BudgetHandler) DeleteBudget(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(uuid.UUID)

	budgetID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		http.Error(w, "Invalid budget id", http.StatusBadRequest)
		return
	}

	if err := h.uc.DeleteBudget(r.Context(), userID, budgetID); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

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

type AnalyticsHandler struct {
	uc domain.AnalyticsUseCase
}

func NewAnalyticsHandler(uc domain.AnalyticsUseCase) *AnalyticsHandler {
	return &AnalyticsHandler{uc: uc}
}

func (h *AnalyticsHandler) RegisterRoutes(r chi.Router) {
	r.Get("/summary", h.GetSummary)
}

func (h *AnalyticsHandler) GetSummary(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(uuid.UUID)

	timezone := r.URL.Query().Get("tz")
	if timezone == "" {
		timezone = "UTC"
	}
	location, err := time.LoadLocation(timezone)
	if err != nil {
		http.Error(w, "Invalid timezone", http.StatusBadRequest)
		return
	}

	now := time.Now().In(location)
	monthStart := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, location)

	if rawMonth := r.URL.Query().Get("month"); rawMonth != "" {
		parsed, err := time.ParseInLocation("2006-01", rawMonth, location)
		if err != nil {
			http.Error(w, "Invalid month, expected YYYY-MM", http.StatusBadRequest)
			return
		}
		monthStart = parsed
	}

	monthEnd := monthStart.AddDate(0, 1, 0)

	summary, err := h.uc.GetSummary(r.Context(), userID, monthStart, monthEnd)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(summary)
}

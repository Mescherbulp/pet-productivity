package http

import (
	"encoding/json"
	"net/http"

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

	summary, err := h.uc.GetSummary(r.Context(), userID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(summary)
}
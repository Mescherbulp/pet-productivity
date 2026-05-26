package http

import (
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"github.com/mescherbulp/pet-productivity/internal/delivery/http/middleware"
	"github.com/mescherbulp/pet-productivity/internal/domain"
)

type FinanceHandler struct {
	financeUC domain.FinanceUseCase
}

func NewFinanceHandler(financeUC domain.FinanceUseCase) *FinanceHandler {
	return &FinanceHandler{financeUC: financeUC}
}

func (h *FinanceHandler) RegisterRoutes(r chi.Router) {
	r.Post("/transactions", h.AddTransaction)
	r.Get("/transactions", h.GetTransactions)
	r.Delete("/transactions/{id}", h.DeleteTransaction)
}

// Структура, которую мы ожидаем от фронтенда (всего одно поле!)
type addTransactionRequest struct {
	Text string `json:"text"`
}

func (h *FinanceHandler) AddTransaction(w http.ResponseWriter, r *http.Request) {
	// 1. Достаем user_id из контекста. 
	// Мы уверены, что он там есть и он правильного типа, так как запрос прошел через AuthMiddleware
	userID, ok := r.Context().Value(middleware.UserIDKey).(uuid.UUID)
	if !ok {
		http.Error(w, "Unauthorized: missing user_id in context", http.StatusUnauthorized)
		return
	}

	// 2. Читаем JSON
	var req addTransactionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}

	// 3. Отдаем строку в нашу умную бизнес-логику
	tx, err := h.financeUC.ParseAndAdd(r.Context(), userID, req.Text)
	if err != nil {
		// Если парсер вернул ошибку (например, строка не начинается с числа)
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	// 4. Отдаем успешный результат
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(tx)
}

func (h *FinanceHandler) GetTransactions(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(uuid.UUID)

	// Хардкодим лимит в 50 для MVP (в будущем можно брать из query параметров ?limit=50)
	txs, err := h.financeUC.GetTransactions(r.Context(), userID, 50, 0)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(txs)
}

func (h *FinanceHandler) DeleteTransaction(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(uuid.UUID)

	txIDStr := chi.URLParam(r, "id")
	txID, err := uuid.Parse(txIDStr)
	if err != nil {
		http.Error(w, "Invalid transaction ID", http.StatusBadRequest)
		return
	}

	err = h.financeUC.DeleteTransaction(r.Context(), userID, txID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.WriteHeader(http.StatusOK)
}

package http

import (
	"encoding/csv"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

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
	r.Get("/tags", h.GetTags)
	r.Get("/transactions/export", h.ExportTransactionsCSV)
	r.Get("/transactions/day", h.GetDaySummary)
	r.Get("/transactions/suggest", h.SuggestTags)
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

	query := r.URL.Query()

	limit := int32(50)
	if rawLimit := query.Get("limit"); rawLimit != "" {
		parsed, err := strconv.ParseInt(rawLimit, 10, 32)
		if err != nil || parsed <= 0 {
			http.Error(w, "Invalid limit", http.StatusBadRequest)
			return
		}
		limit = int32(parsed)
	}

	tag := strings.TrimSpace(query.Get("tag"))

	var before time.Time
	var beforeID uuid.UUID
	beforeRaw := query.Get("before")
	beforeIDRaw := query.Get("before_id")
	if beforeRaw != "" || beforeIDRaw != "" {
		if beforeRaw == "" || beforeIDRaw == "" {
			http.Error(w, "before and before_id must be passed together", http.StatusBadRequest)
			return
		}

		parsedTime, err := time.Parse(time.RFC3339Nano, beforeRaw)
		if err != nil {
			http.Error(w, "Invalid before cursor", http.StatusBadRequest)
			return
		}
		parsedID, err := uuid.Parse(beforeIDRaw)
		if err != nil {
			http.Error(w, "Invalid before_id cursor", http.StatusBadRequest)
			return
		}

		before = parsedTime
		beforeID = parsedID
	}

	page, err := h.financeUC.GetTransactions(r.Context(), userID, domain.TransactionQuery{
		Tag:      tag,
		Before:   before,
		BeforeID: beforeID,
		Limit:    limit,
	})
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(page)
}

func (h *FinanceHandler) GetDaySummary(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(uuid.UUID)

	rawDate := r.URL.Query().Get("date")
	timezone := r.URL.Query().Get("tz")
	if timezone == "" {
		timezone = "UTC"
	}

	location, err := time.LoadLocation(timezone)
	if err != nil {
		http.Error(w, "Invalid timezone", http.StatusBadRequest)
		return
	}

	dayStart, err := time.ParseInLocation("2006-01-02", rawDate, location)
	if err != nil {
		http.Error(w, "Invalid date, expected YYYY-MM-DD", http.StatusBadRequest)
		return
	}

	summary, err := h.financeUC.GetDaySummary(r.Context(), userID, dayStart, dayStart.AddDate(0, 0, 1))
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(summary)
}

func (h *FinanceHandler) GetTags(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(uuid.UUID)

	tags, err := h.financeUC.GetTags(r.Context(), userID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	if tags == nil {
		tags = []domain.TagCount{}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(tags)
}

func (h *FinanceHandler) ExportTransactionsCSV(w http.ResponseWriter, r *http.Request) {
	userID, ok := r.Context().Value(middleware.UserIDKey).(uuid.UUID)
	if !ok {
		http.Error(w, "Unauthorized: missing user_id in context", http.StatusUnauthorized)
		return
	}

	txs, err := h.financeUC.GetAllTransactions(r.Context(), userID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	filename := fmt.Sprintf("finance-transactions-%s.csv", time.Now().Format("2006-01-02"))
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", fmt.Sprintf("attachment; filename=%q", filename))

	csvWriter := csv.NewWriter(w)
	defer csvWriter.Flush()

	if err := csvWriter.Write([]string{"date", "time", "amount", "description", "tags"}); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	for _, tx := range txs {
		if err := csvWriter.Write([]string{
			tx.CreatedAt.Format("2006-01-02"),
			tx.CreatedAt.Format("15:04:05"),
			fmt.Sprintf("%.2f", tx.Amount),
			tx.Description,
			strings.Join(tx.Tags, ","),
		}); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
	}

	if err := csvWriter.Error(); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
}

func (h *FinanceHandler) SuggestTags(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(uuid.UUID)
	// Берем текст из query-параметра: ?text=Кофе
	text := r.URL.Query().Get("text")
	if text == "" {
		json.NewEncoder(w).Encode([]string{})
		return
	}

	tags, err := h.financeUC.SuggestTags(r.Context(), userID, text)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	// Если tags == nil, возвращаем пустой массив
	if tags == nil {
		tags = []string{}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(tags)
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

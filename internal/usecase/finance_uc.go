package usecase

import (
	"context"
	"errors"
	"regexp"
	"strconv"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/mescherbulp/pet-productivity/internal/domain"
	"github.com/mescherbulp/pet-productivity/internal/repository/postgres"
)

type financeUseCase struct {
	repo domain.FinanceRepository
}

func NewFinanceUseCase(repo domain.FinanceRepository) domain.FinanceUseCase {
	return &financeUseCase{repo: repo}
}

// Регулярка: ищет в начале строки число с опциональным знаком (например -150 или +3000),
// затем пробелы, затем остальной текст
var inputRegex = regexp.MustCompile(`^([+-]?\d+(?:\.\d+)?)\s+(.+)$`)

// Словарь: Корень слова -> Тег
// Мы используем корни слов, чтобы покрыть падежи (например, "пятерочк" поймает "в пятерочке" и "пятерочка")
var keywordToTag = map[string]string{
	// Авто
	"бензин": "авто", "азс": "авто", "лукойл": "авто", "газпром": "авто", "мойка": "авто", "парковк": "авто", "штраф": "авто", "заправк": "авто",
	// Еда
	"продукт": "еда", "пятерочк": "еда", "магнит": "еда", "ашан": "еда", "перекрест": "еда", 
	"кофе": "еда", "кафе": "еда", "ресторан": "еда", "доставк": "еда", "вкусвилл": "еда", "шаурм": "еда",
	// Дом
	"комод": "дом", "мебель": "дом", "коммунал": "дом", "жкх": "дом", "интернет": "дом", "аренд": "дом", "икеа": "дом", "леруа": "дом",
	// Транспорт
	"такси": "транспорт", "метро": "транспорт", "автобус": "транспорт", "проезд": "транспорт", "яндекс.go": "транспорт",
	// Здоровье
	"аптек": "здоровье", "врач": "здоровье", "анализ": "здоровье", "стоматолог": "здоровье",
	// Развлечения
	"кино": "развлечения", "театр": "развлечения", "игр": "развлечения", "подписк": "развлечения",
}

// Функция-предсказатель тегов
func autoPredictTags(description string) []string {
	descLower := strings.ToLower(description)
	var suggested []string
	
	for keyword, tag := range keywordToTag {
		if strings.Contains(descLower, keyword) {
			if !containsTag(suggested, tag) {
				suggested = append(suggested, tag)
			}
		}
	}
	return suggested
}

// Вспомогательная функция проверки наличия элемента в массиве
func containsTag(slice []string, val string) bool {
	for _, item := range slice {
		if item == val {
			return true
		}
	}
	return false
}

func (u *financeUseCase) ParseAndAdd(ctx context.Context, userID uuid.UUID, input string) (*domain.Transaction, error) {
	// 1. Парсим строку
	matches := inputRegex.FindStringSubmatch(strings.TrimSpace(input))
	if len(matches) < 3 {
		return nil, errors.New("invalid format, expected: <amount> <description> [#tags]")
	}

	amountStr := matches[1]
	amount, err := strconv.ParseFloat(amountStr, 64)
	if err != nil {
		return nil, errors.New("invalid amount")
	}

	rawDesc := matches[2]
	var tags []string
	var descWords []string

	// Разделяем описание на слова и ищем теги
	words := strings.Fields(rawDesc)
	for _, word := range words {
		if strings.HasPrefix(word, "#") {
			tags = append(tags, strings.TrimPrefix(word, "#"))
		} else {
			descWords = append(descWords, word)
		}
	}

	// Склеиваем слова обратно в чистое описание (без тегов)
	description := strings.Join(descWords, " ")

	// 2. Конвертируем float64 в тип pgtype.Numeric для драйвера Postgres
	amountNumeric := pgtype.Numeric{}
	_ = amountNumeric.Scan(strconv.FormatFloat(amount, 'f', 2, 64))

	// 3. Сохраняем в БД
	pgTx, err := u.repo.CreateTransaction(ctx, postgres.CreateTransactionParams{
		UserID:      userID,
		Amount:      amountNumeric,
		Description: description,
		Tags:        tags, // Если тегов нет, передастся nil (в БД попадет пустой массив, мы задавали это в SQL)
	})
	if err != nil {
		return nil, err
	}

	// 4. Возвращаем результат
	return &domain.Transaction{
		ID:          pgTx.ID,
		UserID:      pgTx.UserID,
		Amount:      amount,
		Description: pgTx.Description,
		Tags:        pgTx.Tags,
		CreatedAt:   pgTx.CreatedAt.Time,
	}, nil
}

func (u *financeUseCase) GetTransactions(ctx context.Context, userID uuid.UUID, limit, offset int32) ([]domain.Transaction, error) {
	pgTxs, err := u.repo.ListTransactions(ctx, postgres.ListTransactionsParams{
		UserID: userID,
		Limit:  limit,
		Offset: offset,
	})
	if err != nil {
		return nil, err
	}

	res := make([]domain.Transaction, len(pgTxs))
	for i, tx := range pgTxs {
		// Конвертируем Numeric из Postgres обратно в обычный Float64
		val, _ := tx.Amount.Float64Value()

		res[i] = domain.Transaction{
			ID:          tx.ID,
			UserID:      tx.UserID,
			Amount:      val.Float64,
			Description: tx.Description,
			Tags:        tx.Tags,
			CreatedAt:   tx.CreatedAt.Time,
		}
	}
	return res, nil
}

func (u *financeUseCase) GetAllTransactions(ctx context.Context, userID uuid.UUID) ([]domain.Transaction, error) {
	pgTxs, err := u.repo.ListAllTransactions(ctx, userID)
	if err != nil {
		return nil, err
	}

	res := make([]domain.Transaction, len(pgTxs))
	for i, tx := range pgTxs {
		val, _ := tx.Amount.Float64Value()

		res[i] = domain.Transaction{
			ID:          tx.ID,
			UserID:      tx.UserID,
			Amount:      val.Float64,
			Description: tx.Description,
			Tags:        tx.Tags,
			CreatedAt:   tx.CreatedAt.Time,
		}
	}

	return res, nil
}

func (u *financeUseCase) DeleteTransaction(ctx context.Context, userID, txID uuid.UUID) error {
	type deleteTx interface {
		DeleteTransaction(context.Context, postgres.DeleteTransactionParams) error
	}

	if delRepo, ok := u.repo.(deleteTx); ok {
		return delRepo.DeleteTransaction(ctx, postgres.DeleteTransactionParams{
			ID:     txID,
			UserID: userID,
		})
	}

	return errors.New("delete transaction not supported by repository")
}

func (u *financeUseCase) SuggestTags(ctx context.Context, input string) ([]string, error) {
	// Предсказываем теги на основе текста
	return autoPredictTags(input), nil
}
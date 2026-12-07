package usecase

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"golang.org/x/crypto/bcrypt"

	"github.com/mescherbulp/pet-productivity/internal/domain"
	"github.com/mescherbulp/pet-productivity/internal/repository/postgres"
)

type fakeUserRepo struct {
	createParams postgres.CreateUserParams
	createCalled bool
	createErr    error
	user         postgres.User
	getErr       error
}

func (f *fakeUserRepo) CreateUser(ctx context.Context, arg postgres.CreateUserParams) (postgres.User, error) {
	f.createParams = arg
	f.createCalled = true
	if f.createErr != nil {
		return postgres.User{}, f.createErr
	}
	return postgres.User{
		ID:           uuid.New(),
		Email:        arg.Email,
		PasswordHash: arg.PasswordHash,
		CreatedAt:    pgtype.Timestamptz{Time: time.Now(), Valid: true},
	}, nil
}

func (f *fakeUserRepo) GetUserByEmail(ctx context.Context, email string) (postgres.User, error) {
	if f.getErr != nil {
		return postgres.User{}, f.getErr
	}
	return f.user, nil
}

func TestNormalizeEmailAndValidation(t *testing.T) {
	if got := normalizeEmail("  Test@Example.COM "); got != "test@example.com" {
		t.Errorf("normalizeEmail = %q, want %q", got, "test@example.com")
	}

	valid := []string{"test@example.com", "a.b+tag@sub.domain.ru"}
	for _, email := range valid {
		if !isValidEmail(email) {
			t.Errorf("isValidEmail(%q) = false, want true", email)
		}
	}

	invalid := []string{"", "not-an-email", "a@b", "a b@example.com"}
	for _, email := range invalid {
		if isValidEmail(email) {
			t.Errorf("isValidEmail(%q) = true, want false", email)
		}
	}
}

func TestRegisterValidationErrors(t *testing.T) {
	uc := NewAuthUseCase(&fakeUserRepo{}, "secret")

	if _, err := uc.Register(context.Background(), "bad-email", "password123"); !errors.Is(err, domain.ErrInvalidEmail) {
		t.Errorf("invalid email error = %v, want ErrInvalidEmail", err)
	}

	if _, err := uc.Register(context.Background(), "test@example.com", "short"); !errors.Is(err, domain.ErrPasswordTooShort) {
		t.Errorf("short password error = %v, want ErrPasswordTooShort", err)
	}
}

func TestRegisterNormalizesEmailAndHashesPassword(t *testing.T) {
	repo := &fakeUserRepo{}
	uc := NewAuthUseCase(repo, "secret")

	user, err := uc.Register(context.Background(), "  Test@Example.COM ", "password123")
	if err != nil {
		t.Fatalf("Register returned error: %v", err)
	}

	if user.Email != "test@example.com" {
		t.Errorf("email = %q, want normalized", user.Email)
	}
	if repo.createParams.Email != "test@example.com" {
		t.Errorf("stored email = %q, want normalized", repo.createParams.Email)
	}
	if err := bcrypt.CompareHashAndPassword([]byte(repo.createParams.PasswordHash), []byte("password123")); err != nil {
		t.Errorf("stored hash does not match password: %v", err)
	}
}

func TestRegisterMapsUniqueViolation(t *testing.T) {
	repo := &fakeUserRepo{createErr: &pgconn.PgError{Code: "23505"}}
	uc := NewAuthUseCase(repo, "secret")

	if _, err := uc.Register(context.Background(), "test@example.com", "password123"); !errors.Is(err, domain.ErrEmailTaken) {
		t.Errorf("error = %v, want ErrEmailTaken", err)
	}
}

func TestLogin(t *testing.T) {
	hash, err := bcrypt.GenerateFromPassword([]byte("password123"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	userID := uuid.New()
	repo := &fakeUserRepo{user: postgres.User{
		ID:           userID,
		Email:        "test@example.com",
		PasswordHash: string(hash),
	}}
	uc := NewAuthUseCase(repo, "secret")

	token, err := uc.Login(context.Background(), " TEST@example.com ", "password123")
	if err != nil {
		t.Fatalf("Login returned error: %v", err)
	}

	parsed, err := jwt.Parse(token, func(token *jwt.Token) (interface{}, error) {
		if token.Method.Alg() != jwt.SigningMethodHS256.Alg() {
			return nil, errors.New("unexpected signing method")
		}
		return []byte("secret"), nil
	})
	if err != nil || !parsed.Valid {
		t.Fatalf("token is not valid: %v", err)
	}

	claims, ok := parsed.Claims.(jwt.MapClaims)
	if !ok || claims["user_id"] != userID.String() {
		t.Errorf("claims user_id = %v, want %v", claims["user_id"], userID)
	}
}

func TestLoginRejectsWrongPassword(t *testing.T) {
	hash, err := bcrypt.GenerateFromPassword([]byte("password123"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	repo := &fakeUserRepo{user: postgres.User{ID: uuid.New(), PasswordHash: string(hash)}}
	uc := NewAuthUseCase(repo, "secret")

	if _, err := uc.Login(context.Background(), "test@example.com", "wrong-password"); !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Errorf("error = %v, want ErrInvalidCredentials", err)
	}
}

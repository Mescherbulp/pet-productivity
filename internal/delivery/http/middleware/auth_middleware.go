package middleware

import (
	"context"
	"net/http"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

// Ключ для контекста (чтобы избежать коллизий типов)
type contextKey string

const UserIDKey contextKey = "user_id"

// AuthMiddleware проверяет JWT из HttpOnly cookie
func AuthMiddleware(jwtSecret string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			// 1. Достаем куку
			cookie, err := r.Cookie("jwt")
			if err != nil {
				http.Error(w, "Unauthorized: missing token", http.StatusUnauthorized)
				return
			}

			// 2. Парсим и валидируем токен
			token, err := jwt.Parse(cookie.Value, func(token *jwt.Token) (interface{}, error) {
				return []byte(jwtSecret), nil
			}, jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}))

			if err != nil || !token.Valid {
				http.Error(w, "Unauthorized: invalid token", http.StatusUnauthorized)
				return
			}

			// 3. Достаем user_id из payload токена
			claims, ok := token.Claims.(jwt.MapClaims)
			if !ok {
				http.Error(w, "Unauthorized: invalid claims", http.StatusUnauthorized)
				return
			}

			userIDStr, ok := claims["user_id"].(string)
			if !ok {
				http.Error(w, "Unauthorized: invalid user_id format", http.StatusUnauthorized)
				return
			}

			userID, err := uuid.Parse(userIDStr)
			if err != nil {
				http.Error(w, "Unauthorized: cannot parse UUID", http.StatusUnauthorized)
				return
			}

			// 4. Кладем user_id в контекст и передаем запрос дальше по цепочке
			ctx := context.WithValue(r.Context(), UserIDKey, userID)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

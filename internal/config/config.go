package config

import (
	"log"

	"github.com/ilyakaznacheev/cleanenv"
)

type Config struct {
	HTTPPort     string `env:"HTTP_PORT" env-default:"8080"`
	PGURL        string `env:"PG_URL" env-required:"true"`
	JWTSecret    string `env:"JWT_SECRET" env-required:"true"`
	CookieSecure bool   `env:"COOKIE_SECURE" env-default:"false"`
}

// LoadConfig читает переменные из .env файла или системного окружения
func LoadConfig() *Config {
	var cfg Config

	// Пытаемся загрузить из .env, если файла нет (например, в Docker) - прочитает из системы
	if err := cleanenv.ReadConfig(".env", &cfg); err != nil {
		log.Printf("Cannot read .env file, reading from system env: %s", err)
		if err := cleanenv.ReadEnv(&cfg); err != nil {
			log.Fatalf("Cannot load config: %s", err)
		}
	}

	return &cfg
}

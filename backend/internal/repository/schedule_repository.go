package repository

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
)

type ScheduleRepository interface {
	CreateSchedule(context.Context, domain.Schedule, string) error
	ListSchedules(context.Context, domain.ScheduleFilter) ([]domain.Schedule, int, error)
	GetSchedule(context.Context, *uuid.UUID, uuid.UUID) (domain.Schedule, error)
	UpdateSchedule(context.Context, domain.Schedule, string) (domain.Schedule, error)
	CancelSchedule(context.Context, *uuid.UUID, uuid.UUID, time.Time) (domain.Schedule, error)
}

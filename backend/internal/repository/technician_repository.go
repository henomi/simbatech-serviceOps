package repository

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
)

type TechnicianRepository interface {
	CreateTechnician(context.Context, domain.Technician) error
	ListTechnicians(context.Context, domain.TechnicianFilter) ([]domain.Technician, int, error)
	GetTechnician(context.Context, *uuid.UUID, uuid.UUID) (domain.Technician, error)
	UpdateTechnician(context.Context, domain.Technician) (domain.Technician, error)
	DeactivateTechnician(context.Context, *uuid.UUID, uuid.UUID, time.Time) (domain.Technician, error)
	GetAvailability(context.Context, *uuid.UUID, uuid.UUID) (domain.TechnicianAvailability, error)
	UpdateAvailability(context.Context, *uuid.UUID, uuid.UUID, domain.TechnicianAvailability) (domain.TechnicianAvailability, error)
	UpdateLocation(context.Context, *uuid.UUID, uuid.UUID, *float64, *float64, time.Time) (domain.Technician, error)
}

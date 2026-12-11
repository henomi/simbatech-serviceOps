package repository

import (
	"context"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
)

type ServiceRequestRepository interface {
	CreateServiceRequest(context.Context, domain.ServiceRequest) error
	ListServiceRequests(context.Context, domain.ServiceRequestFilter) ([]domain.ServiceRequest, int, error)
	GetServiceRequest(context.Context, *uuid.UUID, uuid.UUID) (domain.ServiceRequest, error)
	UpdateServiceRequest(context.Context, domain.ServiceRequest) (domain.ServiceRequest, error)
	ConvertServiceRequest(context.Context, domain.ServiceRequest, domain.ServiceRequestConversion) (domain.ServiceRequestConversion, error)
}

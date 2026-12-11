package memory

import (
	"context"
	"encoding/json"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/repository"
)

type ServiceRequestMemoryRepository struct {
	mu         sync.RWMutex
	requests   map[uuid.UUID]domain.ServiceRequest
	workOrders repository.WorkOrderRepository
}

func NewServiceRequestMemoryRepository(workOrders ...repository.WorkOrderRepository) *ServiceRequestMemoryRepository {
	repo := &ServiceRequestMemoryRepository{requests: make(map[uuid.UUID]domain.ServiceRequest)}
	if len(workOrders) > 0 {
		repo.workOrders = workOrders[0]
	}
	return repo
}

func (r *ServiceRequestMemoryRepository) CreateServiceRequest(_ context.Context, request domain.ServiceRequest) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.requests[request.ID] = cloneServiceRequest(request)
	return nil
}

func (r *ServiceRequestMemoryRepository) ListServiceRequests(_ context.Context, filter domain.ServiceRequestFilter) ([]domain.ServiceRequest, int, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	search := strings.ToLower(strings.TrimSpace(filter.Search))
	requests := make([]domain.ServiceRequest, 0)
	for _, request := range r.requests {
		if request.ArchivedAt != nil ||
			(filter.CompanyID != nil && request.CompanyID != *filter.CompanyID) ||
			(filter.CustomerID != nil && request.CustomerID != *filter.CustomerID) ||
			(filter.AssetID != nil && (request.AssetID == nil || *request.AssetID != *filter.AssetID)) ||
			(filter.Status != "" && request.Status != filter.Status) {
			continue
		}
		if search != "" && !strings.Contains(strings.ToLower(request.Title+" "+request.Description+" "+request.Category), search) {
			continue
		}
		requests = append(requests, cloneServiceRequest(request))
	}
	sort.Slice(requests, func(i, j int) bool { return requests[i].CreatedAt.After(requests[j].CreatedAt) })
	total := len(requests)
	start := filter.Offset
	if start < 0 {
		start = 0
	}
	if start > total {
		start = total
	}
	end := start + filter.Limit
	if filter.Limit <= 0 || end > total {
		end = total
	}
	return requests[start:end], total, nil
}

func (r *ServiceRequestMemoryRepository) GetServiceRequest(_ context.Context, companyID *uuid.UUID, requestID uuid.UUID) (domain.ServiceRequest, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	request, ok := r.requests[requestID]
	if !ok || request.ArchivedAt != nil || (companyID != nil && request.CompanyID != *companyID) {
		return domain.ServiceRequest{}, domain.ErrServiceRequestNotFound
	}
	return cloneServiceRequest(request), nil
}

func (r *ServiceRequestMemoryRepository) UpdateServiceRequest(_ context.Context, request domain.ServiceRequest) (domain.ServiceRequest, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	existing, ok := r.requests[request.ID]
	if !ok || existing.ArchivedAt != nil || existing.CompanyID != request.CompanyID {
		return domain.ServiceRequest{}, domain.ErrServiceRequestNotFound
	}
	r.requests[request.ID] = cloneServiceRequest(request)
	return cloneServiceRequest(request), nil
}

func (r *ServiceRequestMemoryRepository) ConvertServiceRequest(
	ctx context.Context,
	request domain.ServiceRequest,
	conversion domain.ServiceRequestConversion,
) (domain.ServiceRequestConversion, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	existing, ok := r.requests[request.ID]
	if !ok || existing.ArchivedAt != nil || existing.CompanyID != request.CompanyID {
		return domain.ServiceRequestConversion{}, domain.ErrServiceRequestNotFound
	}
	if existing.LinkedWorkOrderID != nil {
		return domain.ServiceRequestConversion{}, domain.ErrServiceRequestAlreadyConverted
	}
	if r.workOrders != nil {
		start, _ := time.Parse("15:04", conversion.ScheduledStart)
		end := start.Add(2 * time.Hour).Format("15:04")
		workOrder := domain.WorkOrder{
			ID: conversion.WorkOrderID, CompanyID: request.CompanyID, SourceRequestID: &request.ID,
			Title: request.Title, Description: request.Description, Type: conversion.WorkOrderType,
			Category: request.Category, CustomerID: request.CustomerID, LocationID: request.LocationID,
			AssetID: request.AssetID, AssignedTeamID: request.AssignedTeamID, Priority: request.Priority,
			Status: "Open", ScheduledDate: conversion.ScheduledDate, ScheduledStart: conversion.ScheduledStart,
			ScheduledEnd: end, EstimatedDurationHours: 2,
			SLARisk: "On Track", WorkLogs: []json.RawMessage{}, Checklist: []json.RawMessage{},
			PartsUsed: []json.RawMessage{}, Timeline: append([]domain.ServiceRequestEvent(nil), request.Timeline...),
			CreatedAt: request.UpdatedAt, UpdatedAt: request.UpdatedAt,
		}
		if err := r.workOrders.CreateWorkOrder(ctx, workOrder); err != nil {
			return domain.ServiceRequestConversion{}, err
		}
	}
	r.requests[request.ID] = cloneServiceRequest(request)
	conversion.ServiceRequest = cloneServiceRequest(request)
	return conversion, nil
}

func cloneServiceRequest(request domain.ServiceRequest) domain.ServiceRequest {
	request.Timeline = append([]domain.ServiceRequestEvent(nil), request.Timeline...)
	if request.AssetID != nil {
		id := *request.AssetID
		request.AssetID = &id
	}
	if request.LinkedWorkOrderID != nil {
		id := *request.LinkedWorkOrderID
		request.LinkedWorkOrderID = &id
	}
	if request.ArchivedAt != nil {
		archivedAt := *request.ArchivedAt
		request.ArchivedAt = &archivedAt
	}
	return request
}

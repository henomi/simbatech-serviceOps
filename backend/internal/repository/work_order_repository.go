package repository

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
)

type WorkOrderRepository interface {
	CreateWorkOrder(context.Context, domain.WorkOrder) error
	ListWorkOrders(context.Context, domain.WorkOrderFilter) ([]domain.WorkOrder, int, error)
	GetWorkOrder(context.Context, *uuid.UUID, uuid.UUID) (domain.WorkOrder, error)
	UpdateWorkOrder(context.Context, domain.WorkOrder) (domain.WorkOrder, error)
	UpdateWorkOrderPriority(context.Context, *uuid.UUID, uuid.UUID, string, time.Time) (domain.WorkOrder, error)
	ArchiveWorkOrder(context.Context, *uuid.UUID, uuid.UUID, time.Time) (domain.WorkOrder, error)
	AddWorkOrderAssignment(context.Context, domain.WorkOrderAssignment) (domain.WorkOrderAssignment, error)
	ListWorkOrderAssignments(context.Context, *uuid.UUID, uuid.UUID) ([]domain.WorkOrderAssignment, error)
	RemoveWorkOrderAssignment(context.Context, *uuid.UUID, uuid.UUID, uuid.UUID) error
	AddWorkOrderAttachment(context.Context, domain.WorkOrderAttachment) (domain.WorkOrderAttachment, error)
	AddWorkOrderAttachmentWithEvent(context.Context, domain.WorkOrderAttachment, domain.ServiceRequestEvent) (domain.WorkOrderAttachment, error)
	ListWorkOrderAttachments(context.Context, *uuid.UUID, uuid.UUID) ([]domain.WorkOrderAttachment, error)
}

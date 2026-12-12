package domain

import "encoding/json"

type AddFieldNoteRequest struct {
	Note string `json:"note"`
}

type SubmitFieldChecklistRequest struct {
	Items []json.RawMessage `json:"items"`
}

type RecordFieldPartRequest struct {
	SKU         string  `json:"sku"`
	Name        string  `json:"name"`
	Quantity    float64 `json:"quantity"`
	UnitCostETB int64   `json:"unit_cost_etb"`
}

type SubmitFieldSignatureRequest struct {
	CustomerName string `json:"customer_name"`
	Signature    string `json:"signature"`
	Acknowledged bool   `json:"acknowledged"`
}

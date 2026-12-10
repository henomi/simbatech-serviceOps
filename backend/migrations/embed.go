package migrations

import "embed"

// FS holds embedded SQL migration files executed in lexical order.
//go:embed *.sql
var FS embed.FS

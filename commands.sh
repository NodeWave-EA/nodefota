#!/usr/bin/env bash

# Format and check run.sh individually
shfmt -w -i 2 -ci run.sh && shellcheck run.sh

# Format all .sh files in the project
command find . -name "*.sh" -exec shfmt -w -i 2 -ci {} +

# Run shellcheck on all .sh files in the project
command find . -name "*.sh" -exec shellcheck {} +

# OR

# Better alternative using fd (if installed)
# Format all .sh files using fd
fd -e sh -x shfmt -w -i 2 -ci

# Run shellcheck on all .sh files using fd
fd -e sh -x shellcheck

# Update project dependencies
bunx npm-check-updates -i --workspaces

# Supabase Types Generation
# Generate types for Supabase
bunx supabase gen types typescript --remote "postgresql://postgres.your-tenant-id:d87b05356aec2027996c168d9562eb5d@127.0.0.1:5432/postgres" --schema public >apps/web/app/types/supabase.db.types.ts

sh run.sh exec db pg_dump -U postgres --schema-only --schema=public

# Backup + Restore Procedure for Yasrah Glass ERP/MES

**Document Date:** 2026-11-28  
**Critical Requirement:** Production deployment — MUST be implemented before production deployment  
**RTO/RPO:** Defined per environment (see below)

---

## 1. RPO (Recovery Point Objective)

| Environment | RPO | Backup Frequency |
|---|---|---|
| **Development** | 24 hours | Daily `pg_dump` at midnight |
| **Staging** | 24 hours | Daily `pg_dump` at midnight |
| **Production** | 4 hours | Every 4 hours during business hours |

## 2. RTO (Recovery Time Objective)

| Environment | RTO | Restore Method |
|---|---|---|
| **Development** | 30 minutes | `pg_restore` from latest backup |
| **Staging** | 30 minutes | `pg_restore` from latest backup |
| **Production** | 1 hour | `pg_restore` from latest backup + verification |

## 3. Backup Procedure

### 3.1 PostgreSQL `pg_dump` Command

```bash
# Production backup (run as postgres user or with appropriate credentials)
pg_dump \
  --host=production-db-host \
  --port=5432 \
  --username=production_db_user \
  --dbname=production_db \
  --format=custom \
  --compress=9 \
  --schema=public \
  --exclude-table=audit_logs \
  --file=/backups/yasrah-production-$(date +%Y%m%d%H%M%S).dump
```

### 3.2 Backup Schedule (Cron)

```bash
# Add to crontab (runs daily at midnight)
0 0 * * * /usr/local/bin/yasrah-backup.sh >> /var/log/yasrah-backup.log 2>&1

# During business hours (every 4 hours for production)
0 */4 * * * /usr/local/bin/yasrah-backup.sh >> /var/log/yasrah-backup.log 2>&1
```

### 3.3 Backup Script (`yasrah-backup.sh`)

```bash
#!/bin/bash
set -e

BACKUP_DIR="/backups"
TIMESTAMP=$(date +%Y%m%d%H%M%S)
BACKUP_FILE="${BACKUP_DIR}/yasrah-production-${TIMESTAMP}.dump"

# Ensure backup directory exists
mkdir -p "${BACKUP_DIR}"

# Take PostgreSQL backup
pg_dump \
  --host=${DB_HOST:-production-db-host} \
  --port=${DB_PORT:-5432} \
  --username=${DB_USERNAME:-postgres} \
  --dbname=${DB_NAME:-production_db} \
  --format=custom \
  --compress=9 \
  --file="${BACKUP_FILE}"

# Rotate backups - keep only last 7 daily + 3 weekly
find "${BACKUP_DIR}" -name "yasrah-production-*.dump" -type f -mtime +7 -delete
find "${BACKUP_DIR}" -name "yasrah-production-*.dump" -type f -mtime +30 -name "*.weekly*" -delete

# Verify backup integrity
pg_restore --list="${BACKUP_FILE}" > /dev/null 2>&1 || {
  echo "FAIL: Backup integrity check failed for ${BACKUP_FILE}"
  exit 1
}

echo "SUCCESS: Backup created at ${BACKUP_FILE}"
```

### 3.3 Restore Procedure

```bash
#!/bin/bash
set -e

# Usage: ./yasrah-restore.sh <backup_file>
BACKUP_FILE="${1}"

if [ -z "${BACKUP_FILE}" ]; then
  echo "Usage: ./yasrah-restore.sh <backup_file>"
  exit 1
fi

if [ ! -f "${BACKUP_FILE}" ]; then
  echo "FAIL: Backup file not found: ${BACKUP_FILE}"
  exit 1
fi

# Ask for confirmation (production only)
echo "WARNING: This will restore the database from ${BACKUP_FILE}"
read -p "Are you sure you want to continue? (y/n) " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
  echo "Restore cancelled."
  exit 0
fi

# Stop the application before restore (recommended)
# systemctl stop yasrah-service

# Restore the database
pg_restore \
  --host=${DB_HOST:-localhost} \
  --port=${DB_PORT:-5432} \
  --username=${DB_USERNAME:-postgres} \
  --dbname=${DB_NAME:-production_db} \
  --disable-triggers \
  "${BACKUP_FILE}"

# Re-enable triggers if applicable
# psql -h ${DB_HOST} -U ${DB_USERNAME} -d ${DB_NAME} -c "SELECT pg_trigger_advisor()"

# Verify restore
pg_dump --if-exists --schema=public --data-only="${BACKUP_FILE}" | psql -h ${DB_HOST} -U ${DB_USERNAME} -d ${DB_NAME}

echo "SUCCESS: Database restored from ${BACKUP_FILE}"
```

## 4. Backup Verification

| Check | Frequency | Method |
|---|---|---|
| **Backup existence** | Daily | Cron job logs + file existence |
| **Backup integrity** | After each backup | `pg_restore --list` verification |
| **Restore test** | Weekly (staging) | Full restore in staging environment |
| **Backup size** | Daily | Monitor disk space usage |
| **Old backups deleted** | Weekly | Automated rotation + deletion |

## 5. Disaster Recovery

| Scenario | RTO | RPO | Owner |
|---|---|---|---|
| **Single node failure** | 1 hour | 4 hours | DevOps Lead |
| **Database corruption** | 2 hours | 4 hours | DevOps Lead |
| **Complete site outage** | 4 hours | 24 hours | Project Manager |
| **Cybersecurity incident** | 8 hours | 24 hours | Security Lead + Project Manager |

## 5. Production Checklist

- [ ] Backup procedure documented (this file)
- [ ] Backup schedule configured (cron + script)
- [ ] Backup integrity verified (pg_restore --list)
- [ ] Restore procedure tested in staging
- [ ] RTO/RPO targets documented
- [ ] Backup storage off-site (S3/MinIO)
- [ ] Key personnel notified of procedure
- [ ] Emergency contact list updated
- [ ] Application service stop/start documented
- [ ] Post-restore validation script tested

---
*This backup + restore procedure is critical for production deployment. Must be completed and tested before production deployment per Phase 15 production readiness requirements.*
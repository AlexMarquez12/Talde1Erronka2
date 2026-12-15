#!/bin/bash
FECHA=$(date +%Y-%m-%d_%H-%M)
DESTINO="/var/backups/wordpress"

# 1. Copia de todos los archivos de WordPress (temas, plugins y uploads)
tar -czf "$DESTINO/wp_files_$FECHA.tar.gz" -C /var/www/html --exclude="glpi" .

# 2. Copia de la base de datos de WordPress desde db01 (192.168.10.3)
mysqldump -h 192.168.10.3 -u admin_bio -p'********' wordpress > "$DESTINO/wp_db_$FECHA.sql"

# 3. Mantener solo las copias de los últimos 7 días
find "$DESTINO" -type f -mtime +7 -delete

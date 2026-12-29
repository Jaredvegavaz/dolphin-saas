# Instalar Dolphin en tu propio equipo

Sirve igual para la laptop (Linux Mint) y para un VPS (Ubuntu 24.04).

| Modo | Úsalo para | Se entra desde |
| --- | --- | --- |
| `prueba` | Probar en la laptop | Solo ese equipo: `http://localhost:3000` |
| `tunel` | Laptop publicada, sin abrir puertos en el módem | Cualquier lugar, con tu dominio |
| `dominio` | VPS | Cualquier lugar, con tu dominio |

## 1. Preparar el equipo (una sola vez)

Abre la Terminal y pega esto:

```bash
sudo apt update
sudo apt install -y docker.io docker-compose-v2 docker-buildx git curl gnupg openssl cron
sudo systemctl enable --now docker cron
sudo usermod -aG docker $USER
```

Reinicia el equipo para que el último cambio tenga efecto. Se necesitan unos 25 GB libres.

## 2. Descargar Dolphin

```bash
git clone https://github.com/Jaredvegavaz/dolphin-saas.git
cd dolphin-saas
```

## 3. Preparar la dirección (no hace falta en modo `prueba`)

- **`dominio`**: en donde compraste el dominio, crea un registro **A** que apunte a la IP del VPS.
- **`tunel`**: en Cloudflare, con tu dominio dado de alta, crea un túnel (Zero Trust → Networks → Tunnels).
  Copia su token y agrega una dirección pública con el servicio `http://web:3000`.

## 4. Instalar

```bash
bash deploy/instalar.sh
```

Pregunta el modo y crea las claves. No las mandes por chat ni las subas a GitHub.

**Guarda fuera del equipo** el archivo `deploy/secretos/clave-respaldo` (por ejemplo, en tu administrador de
contraseñas). Sin él, los respaldos no se pueden abrir.

### Crear tu cuenta

Nadie puede abrir una cuenta sin un código. El tuyo, con el correo que escribiste al instalar:

```bash
bash deploy/invitar.sh TU-CORREO
```

Con tu cuenta abierta, toca tu nombre (arriba a la derecha) → **Socios Fundadores**. Ahí ves las solicitudes y creas
los códigos de los restaurantes.

Si instalaste Dolphin antes de que existiera esa pantalla, agrega `PLATFORM_ADMIN_EMAILS=TU-CORREO` a `.env.prod` y
actualiza.

## 5. Copia fuera del equipo

Cada hora se guarda un respaldo en `respaldos/`: quedan todos los de las últimas 48 horas y uno por día durante
14 días. Si el equipo se pierde, se pierden con él, así que manda una copia a otro lado:

```bash
sudo apt install -y rclone
rclone config
```

Crea ahí una conexión, por ejemplo a Google Drive con el nombre `drive`, y escribe en `.env.prod`:

```
RESPALDO_REMOTO=drive:Dolphin
```

Los archivos viajan cifrados. Afuera quedan hasta 24 copias por hora (`por-hora/`) y 31 por día (`por-dia/`); cada
una reemplaza a la del día o mes anterior. Para usar una, bájala y dásela a `deploy/restaurar.sh`.

## 6. Avisos a tu teléfono

- **Si Dolphin se cae**: en un servicio como UptimeRobot, vigila `https://TU-DIRECCION/api/health`.
- **Si una hora no hubo respaldo**: en un servicio como Healthchecks.io, crea un aviso de cada hora y pega su dirección en
  `.env.prod` como `RESPALDO_AVISO_URL=`.

## 7. Proteger el equipo

En los dos:

```bash
sudo apt install -y unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades
```

Solo en el VPS, entra con llave SSH en lugar de contraseña. **Comprueba en otra ventana que la llave funciona**
antes de seguir, o te puedes quedar fuera. Después:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443
sudo ufw enable
echo 'PasswordAuthentication no' | sudo tee /etc/ssh/sshd_config.d/00-dolphin.conf
sudo systemctl restart ssh
```

En la laptop: desactiva la suspensión, también al cerrar la tapa, y déjala conectada a la corriente.

## Uso diario

| Quiero | Comando |
| --- | --- |
| Actualizar Dolphin | `bash deploy/actualizar.sh` |
| Crear un código de registro | `bash deploy/invitar.sh CORREO` |
| Volver a programar los respaldos | `bash deploy/programar.sh` |
| Respaldar ahora | `bash deploy/respaldar.sh` |
| Regresar a un respaldo | `bash deploy/restaurar.sh respaldos/dolphin-FECHA.dump.gpg` |
| Ver si está funcionando | `docker ps` |
| Ver errores | `docker logs --tail 100 dolphin-web-1` |

Actualiza fuera del horario de servicio: hay una pausa de unos segundos. Si la versión nueva no responde, regresa
sola a la anterior.

Restaurar no borra la base que tenías: la guarda con otro nombre.

## Mudarse de la laptop al VPS

1. En la laptop: `bash deploy/respaldar.sh`.
2. En el VPS: instala con los pasos 1 a 4.
3. Copia al VPS el respaldo y el archivo `deploy/secretos/clave-respaldo` de la laptop, en ese mismo lugar.
4. En el VPS: `bash deploy/restaurar.sh respaldos/dolphin-FECHA.dump.gpg`.
5. Entra y revisa ventas y menú antes de apagar la laptop.

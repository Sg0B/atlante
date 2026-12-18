# Installazione su VPS · Docker e Caddy

Destinazione prevista: VPS Aruba, dominio atlante.sourlemon.cloud. Questa guida descrive i passi. Nessuna modifica al VPS è stata eseguita dal repository.

## Requisiti

Docker Engine con Compose v2 e Caddy già attivo sul VPS. Il record DNS di atlante.sourlemon.cloud deve puntare al VPS prima di attivare HTTPS.

## Prima installazione

```sh
git clone https://github.com/Sg0B/atlante.git && cd atlante
cp .env.example .env          # adattare DATASET_KIND e PUBLIC_ORIGIN
docker compose up -d --build
docker compose exec atlante node build/server/cli.js user:set giacomo
docker compose exec atlante node build/server/cli.js user:set marco
curl -s http://127.0.0.1:3000/api/health
```

L'immagine costruisce frontend e server con Node 24, gira come utente non privilegiato con filesystem in sola lettura, senza capability, e scrive solo nel volume `atlante-data` montato su /data. La porta è pubblicata solo su 127.0.0.1. Il database non è mai esposto a Internet.

DATASET_KIND va scelto prima della build ed è passato sia alla build del frontend sia al server. Con `catalog` il bundle esclude la demo e il server rifiuta archivi demo. Cambiarlo richiede un nuovo volume o un ripristino coerente.

## Caddy

Aggiungere al Caddyfile esistente, poi ricaricare Caddy:

```caddyfile
atlante.sourlemon.cloud {
	encode zstd gzip
	reverse_proxy 127.0.0.1:3000
	header Strict-Transport-Security "max-age=31536000"
}
```

Se Caddy gira in un container, collegarlo alla rete di Compose e usare `reverse_proxy atlante:3000` al posto dell'indirizzo locale. TRUST_PROXY=true nel file .env permette al limite tentativi di vedere l'IP reale.

## Import di un archivio

Preferire il Laboratorio Birraio su /admin/import. Da terminale il file passa per stdin, perché il container è in sola lettura:

```sh
docker compose exec -T atlante node build/server/cli.js import - --dry-run < archivio.json
docker compose exec -T atlante node build/server/cli.js import - < archivio.json
```

## Modifiche puntuali (DATA-03)

Piani di modifica per ID, mai un reimport. Il dry-run è il comportamento predefinito; `--apply` crea prima un backup `pre-changes-*.sqlite`. Vedere [DATA-03](DATA-03.md).

```sh
docker compose exec -T atlante node build/server/cli.js changes - < piano-data03.json > changes-dryrun.json
docker compose exec -T atlante node build/server/cli.js changes - --apply < piano-data03.json > changes-apply.json
```

## Backup e ripristino

```sh
docker compose exec atlante node build/server/cli.js backup
docker compose cp atlante:/data/backups ./backups-locali   # copia fuori dal VPS
```

Programmare il backup con cron sul VPS e conservare copie fuori dal server. Ripristino:

```sh
docker compose stop atlante
docker compose run --rm atlante node build/server/cli.js restore /data/backups/atlante-AAAAMMGGThhmmssZ.sqlite
docker compose start atlante
```

## Aggiornamento

```sh
git pull
docker compose exec atlante node build/server/cli.js backup
docker compose up -d --build
```

Le migrazioni si applicano all'avvio. Se il database è più recente del codice il server non parte: ripristinare la versione precedente dell'immagine.

## Verificato in questo sprint

Build dell'immagine e avvio con le stesse restrizioni di Compose (sola lettura, nessuna capability, volume nominato): health check Docker healthy, import da stdin, utente, login via HTTP, disponibilità, backup, ripristino a container fermo e riavvio. Non verificati: Caddy, DNS, TLS e il VPS Aruba reale.

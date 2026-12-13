FROM docker.io/library/postgres:16-alpine3.24@sha256:f2f98726820d0342055351c6e9d36e705f5bfffb3dd53ff556325114b08afb6d
USER root
RUN apk upgrade --no-cache
RUN set -eux; \
    test -x /usr/local/bin/gosu; \
    test -L /usr/local/bin/su-exec; \
    test "$(readlink /usr/local/bin/su-exec)" = gosu; \
    apk add --no-cache su-exec; \
    for f in /usr/local/bin/docker-entrypoint.sh /usr/local/bin/docker-ensure-initdb.sh; do \
        test -f "$f"; grep -F 'exec gosu postgres' "$f"; \
        sed -i 's/exec gosu postgres/exec su-exec postgres/' "$f"; \
        if grep -E '(^|[[:space:]])gosu[[:space:]]' "$f"; then exit 1; fi; \
    done; \
    rm /usr/local/bin/su-exec /usr/local/bin/gosu; \
    test "$(su-exec postgres id -u)" = "$(id -u postgres)"; \
    test "$(su-exec postgres id -g)" = "$(id -g postgres)"; \
    postgres --version

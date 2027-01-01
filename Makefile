DOCKER_UID := $(shell id -u)
DOCKER_GID := $(shell id -g)
export DOCKER_UID
export DOCKER_GID

RUN := docker compose run --rm dev

.PHONY: image build test lint e2e package clean destroy

image:
	docker compose build

build: image
	$(RUN) npm run build

test: image
	$(RUN) npm test

lint: image
	$(RUN) npm run types:check

e2e: build
	$(RUN) sh tests/e2e/run.sh

package: image
	rm -rf pack
	mkdir pack
	$(RUN) npm pack --pack-destination pack
	$(RUN) sh scripts/check-package.sh pack

clean:
	rm -rf dist pack

destroy:
	docker compose down -v --rmi local

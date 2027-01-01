DOCKER_UID := $(shell id -u)
DOCKER_GID := $(shell id -g)
export DOCKER_UID
export DOCKER_GID

RUN := docker compose run --rm dev

.PHONY: image build test lint e2e package eval clean destroy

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

# host network: LM Studio listens on localhost
eval: build
	docker run --rm --network host --user $(DOCKER_UID):$(DOCKER_GID) \
		--label local.repo=non7top/opencode-plugin-command-gate --label local.purpose=eval --label local.lifecycle=disposable \
		-e MODEL -e BASE_URL -e API_KEY -e TEMPERATURE -e THINKING -e DELAY_MS -v $(CURDIR):/app:ro -v $(CURDIR)/eval/results:/app/eval/results \
		opencode-plugin-command-gate-dev node /app/eval/run.mjs

clean:
	rm -rf dist pack

destroy:
	docker compose down -v --rmi local

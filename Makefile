# Ubunclip development commands. These targets are the single entry point
# for local development and CI; workflows call `make` instead of
# duplicating logic. See docs/ci-cd.md.

SHELL := /bin/bash

.PHONY: help lint test validate build build-deb install uninstall clean

help: ## Show available targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  make %-11s %s\n", $$1, $$2}'

lint: ## Run ESLint (installs dev dependencies on first run)
	@if [ ! -x node_modules/.bin/eslint ]; then \
		echo "Installing development dependencies (npm ci) ..."; \
		npm ci --ignore-scripts; \
	fi
	node_modules/.bin/eslint extension.js history.js prefs.js tests/*.js eslint.config.js

test: ## Run unit tests (Node) and the GJS smoke test when gjs is available
	node --test tests/history.test.js
	@if command -v gjs >/dev/null 2>&1; then \
		echo "Running tests/gjs-smoke.js under $$(gjs --version)"; \
		gjs -m tests/gjs-smoke.js; \
	else \
		echo "WARNING: gjs not found; GJS smoke test SKIPPED (not passed)."; \
		echo "         Install it with: sudo apt install gjs"; \
	fi

validate: ## Validate metadata, structure, schemas and imports (optional: TAG=v1.0.0)
	./scripts/validate.sh "$(TAG)"

build: ## Build the distributable extension ZIP and checksum into dist/
	./scripts/build.sh

build-deb: build ## Build the Ubuntu .deb and checksum into dist/
	./scripts/build-deb.sh

install: ## Build and install into the current user session
	./scripts/install.sh

uninstall: ## Disable and uninstall from the current user session
	./scripts/uninstall.sh

clean: ## Remove build artifacts (keeps node_modules; use rm -rf node_modules to remove it)
	rm -rf dist
	rm -f ./*.shell-extension.zip schemas/gschemas.compiled

ARG NODE_VERSION=26
FROM node:${NODE_VERSION}-slim

LABEL local.repo="non7top/opencode-plugin-command-gate" \
      local.purpose="build and test the opencode-plugin-command-gate npm package" \
      local.lifecycle="disposable"

RUN rm -rf /var/lib/apt/lists/* && apt-get update \
    && apt-get install -y --no-install-recommends tmux && rm -rf /var/lib/apt/lists/*

# Dependencies live at /node_modules, outside the bind-mounted /app, so the
# mount never hides them. Node and tsc resolve them by walking up from /app.
ENV HOME=/tmp \
    PATH=/node_modules/.bin:$PATH \
    npm_config_update_notifier=false
COPY package.json package-lock.json /
RUN npm ci && rm -rf /tmp/.npm

WORKDIR /app

# Installing with docker

This is a guide for self-hosting the emscripten port of [isle-portable] so that
you can run your very own copy of LEGO Island! This is a walkthrough from the
most basic setup up to more advanced setups involving optional features, so
please check the various sections and choose which features matter most to you.

**Important:** you will need your own copy of the game to do this! If you don't
have your own copy of the game, then you can always check out https://isle.pizza
instead to play online.

## Minimal docker setup over HTTPS (start here)

The emscripten port of the game takes advantage of advanced web features which
require hosting over a secure domain. If you're trying to host this over your
LAN, then that means HTTPS is **required.** This guide starts you out with Caddy
as the HTTPS reverse proxy.

First, choose a domain you want to use to host the game. You will need to
configure that domain separately (such as through a DNS provider, or choose
`hostname.local` for something that works out of the box). Then, you need to
create two files:

**docker-compose.yml**

```yml
services:
  app:
    image: ghcr.io/isledecomp/isle-portable-emscripten:master
    ports:
      - "6931:6931"
    environment:
      # TODO: replace this with your server domain.
      - __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=.server.domain
    volumes:
      # TODO: replace ASSETS_PATH with the path to your mounted ISO
      - ${ASSETS_PATH}:/assets

  caddy:
    image: caddy:latest
    ports:
      - "6932:6932"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile
      - caddy_data:/data

volumes:
  caddy_data:
```

**Caddyfile**

```caddyfile
# TODO: replace 'my.server.domain'
https://localhost:6932, https://my.server.domain:6932 {
    # TODO: 'tls internal' uses self-signed certificates. You can remove this if
    # you already have your own certificate.
    tls internal
    reverse_proxy app:6931
}
```

Once you have these files in place, you can start this with `docker compose up`.
If everything is working correctly, then you should be able to browse to
https://my.server.domain:6932 on your laptop or phone, click through the
untrusted certificate interstitial warning, and then you should be able to play
LEGO Island!

If you run into any issues, please see the [Troubleshooting](#troubleshooting)
section down below. Issues at this step will usually either mean you are
running into a vite error or your `${ASSETS_PATH}` directory layout is
misconfigured, both of which are covered in more detail in the troubleshooting.

## Adding extra features

The steps below add files to your `${ASSETS_PATH}`. A mounted ISO is read-only, so
if that's what you're using, copy its contents to a regular folder first and point
`${ASSETS_PATH}` at that folder instead.

### HD Textures

The [isle-portable] project offers HD textures to enhance the gameplay
experience. This can be toggled on the "Extras" tab of the Configuration page,
however you need to first add these assets to your server. The comprehensive
guide is available at
https://github.com/isledecomp/isle-portable/wiki/Texture-Pack-Support, but the
TL;DR for this is:

1. [Download the HD texture pack](https://raw.githubusercontent.com/wiki/isledecomp/isle-portable/downloads/hd-textures.zip).
2. Add the HD texture pack to your server's `${ASSETS_PATH}`:

    ```shell
    $ cd "${ASSETS_PATH}"
    $ unzip ~/Downloads/hd-textures.zip
    $ ls -d textures/ # Check that the 'textures' folder was created
    ```

**Restart required:** after installing the HD Textures, you must stop and
restart the docker container.

Remember that HD Textures are not enabled by default. You can toggle this in the
Configuration page after refreshing https://my.server.domain:6932.

### HD Audio

The [isle-portable] project offers HD audio (dialogue and sound effects) to
enhance the gameplay experience. This can be toggled on the "Extras" tab of the
Configuration page, however you need to first add these assets to your server.
The comprehensive guide is available at
https://github.com/isledecomp/isle.pizza#quick-start. The TL;DR for this is:

1. Visit https://github.com/isledecomp/isle-portable/releases/tag/continuous and
   download **isle-hdaudio.zip**.
2. Add the files to your server's `${ASSETS_PATH}` as the `eo` language pack:

    ```shell
    $ cd "${ASSETS_PATH}"
    $ mkdir -p localized/eo/
    $ cd localized/eo/
    $ unzip ~/Downloads/isle-hdaudio.zip
    $ ls -d LEGO # Check that the 'LEGO' folder was created
    ```

**Restart required:** after installing the HD Audio, you must stop and
restart the docker container.

Remember that HD Audio is not enabled by default. You can toggle this in the
Configuration page after refreshing https://my.server.domain:6932.

### Other Extras

The [isle-portable] project offers 4 other extras which require additional
downloads: HD Music, Widescreen Art, Longer Bad Ending, and Rabbits.
These can all be toggled on the "Extras" tab of the Configuration page, however
you need to first add these assets to your server. The comprehensive guide is
available at https://github.com/isledecomp/isle.pizza#quick-start. The TL;DR for
this is:

1. Visit https://github.com/isledecomp/isle-portable/releases/tag/continuous and
   download **isle-assets.zip**.
2. Add the files to your server's `${ASSETS_PATH}` in the `extra` folder:

    ```shell
    $ cd "${ASSETS_PATH}"
    $ mkdir -p extra/
    $ cd extra/
    $ unzip ~/Downloads/isle-assets.zip
    $ ls # You should see 4 '.si' files in this folder
    ```

**Restart required:** after installing the extras, you must stop and
restart the docker container.

Remember that these extras are not enabled by default. You can toggle these in
the Configuration page after refreshing https://my.server.domain:6932.

### Test out playing with modern mode

If you haven't already done so, now is a good time to test out these extras.
Navigate back to https://my.server.domain:6932, go into the Configuration page,
and enable **Modern Mode** at the top. Navigate to the **Extras** tab and you
should see this:

![Extras tab](screenshot_modern_extras.png)

Try launching the game to see how it runs! Come back here when you're ready to
configure more features!

If you run into any issues, please see the [Troubleshooting](#troubleshooting)
section down below. Issues at this step will usually mean the `${ASSETS_PATH}`
directory layout is misconfigured.

## Multiplayer (enabling the relay server)

You can launch the relay server to enable multiplayer! There is no official
docker image for this right now, but you can build it yourself by cloning down
the source code into the same folder where you've set up your
docker-compose.yml.

```shell
$ git clone https://github.com/isledecomp/isle-portable.git
```

Next, you need to make some additions for your docker-compose.yml and also your
Caddyfile.

**docker-compose.yml**

```yml
services:
  app:
    image: ghcr.io/isledecomp/isle-portable-emscripten:master
    ports:
      - "6931:6931"
    environment:
      - __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=.server.domain
      - RELAY_URL=wss://my.server.domain:8789 # <-- Add this line
    volumes:
      - ${ASSETS_PATH}:/assets

  # Add this section
  relay:
    build:
      context: ./isle-portable
      dockerfile: docker/relay/Dockerfile
    ports:
      - "8787:8787"

  caddy:
    image: caddy:latest
    ports:
      - "6932:6932"
      - "8789:8789" # <-- Add this line
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile
      - caddy_data:/data

volumes:
  caddy_data:
```

**Caddyfile**

```caddyfile
https://localhost:6932, https://my.server.domain:6932 {
    tls internal
    reverse_proxy app:6931
}

# Add this section
https://localhost:8789, https://my.server.domain:8789 {
    tls internal
    reverse_proxy relay:8787
}
```

Stop your docker containers and rebuild the project with `docker compose up`.
You should now have a 3rd container (`relay`) and you can test this by
navigating to https://my.server.domain:6932, click on **More** at the top right
corner of the page, and click on **Multiplayer**. You should be able to create
an island to test this out!

<a name="api-server" id="api-server"></a>
## API server (Nick Brick's Memories, and other features)

We can create another docker container for the API server. This offers the "Nick
Brick's Memories" feature for multiplayer, as well as unlocking some other
features (which we'll configure in later steps). There is no official docker
image for this right now, but you can build it yourself by cloning down the
source code into the same folder where you've set up your docker-compose.yml.
**Note:** this uses a different source code repo than the relay server, so make
sure you don't skip the `git clone` step. We are also going to create a folder
which this docker container can use as a volume.

```shell
$ git clone https://github.com/isledecomp/isle.pizza.git
$ mkdir -p api_data
```

Next, you need to make some additions for your docker-compose.yml and also your
Caddyfile.

**docker-compose.yml**

```yml
services:
  app:
    image: ghcr.io/isledecomp/isle-portable-emscripten:master
    ports:
      - "6931:6931"
    environment:
      - __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=.server.domain
      - RELAY_URL=wss://my.server.domain:8789
      - API_URL=https://my.server.domain:8790 # <-- Add this line
    volumes:
      - ${ASSETS_PATH}:/assets

  relay:
    # This section is unchanged from before...

  # Add this section
  api:
    build:
      context: ./isle.pizza
      dockerfile: server/Dockerfile
    ports:
      - "8788:8788"
    environment:
      - MAIN_URL=https://my.server.domain:6932
    volumes:
      - ./api_data:/app/.wrangler # <-- Remember to 'mkdir api_data' before starting the containers.

  caddy:
    image: caddy:latest
    ports:
      - "6932:6932"
      - "8789:8789"
      - "8790:8790" # <-- Add this line
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile
      - caddy_data:/data

volumes:
  caddy_data:
```

**Caddyfile**

```caddyfile
https://localhost:6932, https://my.server.domain:6932 {
    tls internal
    reverse_proxy app:6931
}

https://localhost:8789, https://my.server.domain:8789 {
    tls internal
    reverse_proxy relay:8787
}

# Add this section
https://localhost:8790, https://my.server.domain:8790 {
    tls internal
    reverse_proxy api:8788
}
```

Stop your docker containers and rebuild the project with `docker compose up`.
You should now have a 4th container (`api`) and you can test this by navigating
to https://my.server.domain:6932, click on **More** at the top right corner of
the page, and click on **Latest Memories**. You should see a page that says "No
memories to watch yet." If you see a pulsing skeleton layout that looks like
it's still loading the page, then you've done something wrong: check the
JavaScript console to debug this.

## Discord Authentication

By default, your game progress is saved locally in your own browser. If you'd
like to instead save your state on the server (so that you can maintain your
progress across multiple devices), then you can enable Discord Authentication.

The first step here is to set up a new app in Discord:

1. Discord Developer Portal https://discord.com/developers/applications:
    1. Click New Application (give it a name like "LEGO Island").
    2. Go to OAuth2 in the left sidebar.
    3. Copy Client ID. **Remember this for later**, we will use it as
       `DISCORD_CLIENT_ID` in our docker setup.
    4. Click **Reset Secret** to generate and copy Client Secret. **Remember
       this for later**, we will use it as `DISCORD_CLIENT_SECRET` in our docker
       setup.
    5. Under OAuth2 \> Redirects \> add
       https://my.server.domain:8790/api/auth/callback/discord. **Important:**
       this must match the API server's URL, not the URL that you use to play
       the game in your browser. Make sure the port number is correct!
2. Generate another random secret token. This can be any randomly generated
   string. An easy way to generate this is with `openssl rand -base64 32`.
   **Remember this for later**, we will use it as `BETTER_AUTH_SECRET` in our
   docker setup.
3. Finally, you need to configure all of these in your **docker-compose.yml**

```yml
services:
  app:
    # This section is unchanged from before...

  relay:
    # This section is unchanged from before...

  api:
    build:
      context: ./isle.pizza
      dockerfile: server/Dockerfile
    ports:
      - "8788:8788"
    environment:
      - MAIN_URL=https://my.server.domain:6932
      - API_URL=https://my.server.domain:8790 # <-- Add this line
      - DISCORD_CLIENT_ID=... # <-- Add this line
      - DISCORD_CLIENT_SECRET=... # <-- Add this line
      - BETTER_AUTH_SECRET=... # <-- Add this line
    volumes:
      - ./api_data:/app/.wrangler

  caddy:
    # This section is unchanged from before...

volumes:
  caddy_data:
```

Stop your docker containers and rebuild the project with `docker compose up`.
You should have the same 4 containers, but now you can test Discord
authentication by navigating to https://my.server.domain:6932, click on the
profile icon at the top right corner of the page, and click on **Continue with
Discord**. This will redirect to Discord to finish signing in, then it will
redirect back to your LEGO Island URL. You should see your Discord profile icon
in the top right corner now.

## Troubleshooting

### Filtering the JavaScript console

It can be very helpful to check the JavaScript console while you're setting
things up. If you do this, make sure you adjust the log level to hide INFO log
statements. In Chrome, you can do this with: open Chrome DevTools on the LEGO
Island page (`Ctrl + Shift + J`) \> Open the Console tab (if not already open)
\> Custom levels \> uncheck "verbose" and "info" log levels.

### Vite error

```
Blocked request. This host ("my.server.domain") is not allowed.
To allow this host, add "my.server.domain" to `server.allowedHosts` in vite.config.js.
```

This is fixed by adding `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS` to your main
`app` docker container. Make sure you configure this to match your custom
domain. For example, if you are serving this on `my.server.domain` then you can
configure this variable to be `my.server.domain` or `.server.domain` (which is a
wildcard). The wildcard matches `server.domain` itself and every subdomain under
it, no matter how many levels deep.

Also be aware that this only accepts a single value, not a list of domains.

### HD textures or other extras aren't working

Check your directory structure in your `${ASSETS_PATH}`. A fully configured
asset directory will look like:

```
/path/to/docker/lego-island
└── data <-- This is your ${ASSETS_PATH}
      ├── AUTORUN.INF
      ├── DATA
      │     └── ...
      ├── extra <-- This is for the 4 other game extras
      │     ├── badend.si
      │     ├── hdmusic.si
      │     ├── rabbits.si
      │     └── widescreen.si
      ├── INSTALL.EXE
      ├── Lego
      │     └── ...
      ├── localized
      │     └── eo <-- This is for HD Audio
      │         └── LEGO
      │             └── Scripts
      │                 └── ...
      ├── MSREG
      │     └── ...
      ├── README.HLP
      ├── redist
      │     └── ...
      ├── SETUP
      │     └── ...
      ├── SETUP.EXE
      ├── textures <-- This is for HD Textures
      │     └── ...
      └── WorldNet
          └── ...
```

### `localhost:8788/api/memories/latest` is blocked

You may see JavaScript Console errors like:

```
localhost:8788/api/memories/latest:1  Failed to load resource: net::ERR_BLOCKED_BY_CLIENT
Unable to reach the API server
```

Or like:

```
thumbnails.js:67  GET http://localhost:8788/api/memories/latest net::ERR_FAILED 200 (OK)
Unable to reach the API server
```

If the URL is `localhost`, then this means that you haven't configured the [API
Server](#api-server) yet. If you don't want to enable the API server, then you
can ignore these errors. If you think that you enabled the API server but you're
still seeing these warnings, make sure you configured the `API_URL` environment
variable in the **app** container.

**Note:** if the URL is **not** localhost, then this is a different issue. See
the next troubleshooting step about CORS errors, since this error message can
look very similar.

### CORS errors in the API server (No `Access-Control-Allow-Origin` header is present)

```
(index):1 Access to fetch at 'https://my.server.domain:8790/api/memories/latest' from origin 'https://my.server.domain:6932' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.
```

Setting up the API server may run into CORS errors. You can fix this by
configuring the `MAIN_URL` parameter of the `api` docker container. This
environment variable tells the API server to trust the front end URL's domain
and add this domain to its response headers so that it will be trusted by the
browser.

### 404 (Not Found) when using Discord Auth

If you see an error like this:

```
auth.js:42  POST https://my.server.domain:8790/api/auth/sign-in/social 404 (Not Found)
```

This usually means you didn't set up [Discord
Authentication](#discord-authentication) properly. Make sure you have configured
`DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` with the real values from the
Discord app you created. Remember to also set `BETTER_AUTH_SECRET` as well (this
doesn't cause this specific error message, but it's also important).

[isle-portable]: https://github.com/isledecomp/isle-portable

export const APP_VERSION = '0.2.0';

export const MANIFESTS = {
  avatars: 'manifest/avatars.json',
  emotes: 'manifest/emotes.json',
  worlds: 'manifest/worlds.json'
};

export const DEFAULT_PLAYER = {
  name: 'Nico',
  avatarId: 'lowpoly-shii-professor',
  spawn: [0, 0, 0]
};

export const PERFORMANCE_BUDGET = {
  maxLocalAssetBytes: 8 * 1024 * 1024,
  maxLocalZipEntries: 512,
  maxLocalZipExtractedBytes: 24 * 1024 * 1024,
  maxRemoteAssetBytes: 4 * 1024 * 1024,
  softTriangleLimitAvatar: 2500,
  transformHz: 12,
  networkMessageMaxBytes: 16 * 1024,
  chatMaxLength: 160
};

export const RENDER_PROFILES = {
  mobile: {
    label: 'Mobile',
    pixelRatioCap: 1,
    shadows: false,
    shadowMapSize: 512
  },
  balanced: {
    label: 'Balanced',
    pixelRatioCap: 1.5,
    shadows: true,
    shadowMapSize: 1024
  },
  desktop: {
    label: 'Desktop',
    pixelRatioCap: 2,
    shadows: true,
    shadowMapSize: 1536
  }
};

export const NETWORK_CONFIG = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  iceGatherTimeoutMs: 4500
};

export const WORLD_CONFIG = {
  bounds: 14,
  gravity: -18,
  moveSpeed: 4.2,
  jumpSpeed: 7.2,
  avatarHeight: 1.45,
  avatarRadius: 0.34,
  bubbleMs: 5000
};

const isLocalAccess = (): boolean => {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.local') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  );
};

const local = isLocalAccess();
const origin = local ? window.location.origin : '';
const wsProtocol = local && window.location.protocol === 'https:' ? 'wss:' : 'ws:';
const wsOrigin = local ? `${wsProtocol}//${window.location.host}` : '';

export const environment = {
  production: true,
  apiUrl: local ? `${origin}/_local/backend` : 'https://glossy-backend-server.mimarca.pe',
  apiImageServer: local ? `${origin}/_local/images` : 'https://glossy-image-server.mimarca.pe',
  apiOAuth2Server: local ? `${origin}/_local/backend` : 'https://glossy-backend-server.mimarca.pe',
  googleClientId: local ? '' : '571000702808-b5uvvvelnaff0hbhkfrctitkr6rc7kse.apps.googleusercontent.com',
  wsUrl: local ? `${wsOrigin}/_local/backend/ws` : 'wss://glossy-backend-server.mimarca.pe/ws',
  cloudinaryCloudName: 'dqyqtgkdk',
  cloudinaryUploadPreset: 'glossy_upload_preset',
};

// Google Drive integration for Consulting Engine
// Uses Replit's Google Drive connection

import { google } from 'googleapis';

let connectionSettings: any;

async function getAccessToken() {
  if (connectionSettings && connectionSettings.settings.expires_at && new Date(connectionSettings.settings.expires_at).getTime() > Date.now()) {
    return connectionSettings.settings.access_token;
  }
  
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken) {
    throw new Error('X_REPLIT_TOKEN not found for repl/depl');
  }

  connectionSettings = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=google-drive',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    }
  ).then(res => res.json()).then(data => data.items?.[0]);

  const accessToken = connectionSettings?.settings?.access_token || connectionSettings.settings?.oauth?.credentials?.access_token;

  if (!connectionSettings || !accessToken) {
    throw new Error('Google Drive not connected');
  }
  return accessToken;
}

// WARNING: Never cache this client.
// Access tokens expire, so a new client must be created each time.
export async function getGoogleDriveClient() {
  const accessToken = await getAccessToken();

  const oauth2Client = new google.auth.OAuth2();
  oauth2Client.setCredentials({
    access_token: accessToken
  });

  return google.drive({ version: 'v3', auth: oauth2Client });
}

// List files from Google Drive
export async function listDriveFiles(query?: string, pageSize: number = 20) {
  const drive = await getGoogleDriveClient();
  
  const response = await drive.files.list({
    pageSize,
    fields: 'files(id, name, mimeType, size, webViewLink, createdTime)',
    q: query || "mimeType='application/pdf' or mimeType='application/vnd.openxmlformats-officedocument.wordprocessingml.document' or mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' or mimeType='application/vnd.openxmlformats-officedocument.presentationml.presentation'",
    orderBy: 'modifiedTime desc',
  });

  return response.data.files || [];
}

// Get file content from Google Drive
export async function getFileContent(fileId: string): Promise<string> {
  const drive = await getGoogleDriveClient();
  
  // Get file metadata first
  const metadata = await drive.files.get({
    fileId,
    fields: 'mimeType, name',
  });

  const mimeType = metadata.data.mimeType;

  // For Google Docs, Sheets, Slides - export as text
  if (mimeType?.startsWith('application/vnd.google-apps.')) {
    const exportMimeType = mimeType === 'application/vnd.google-apps.spreadsheet' 
      ? 'text/csv'
      : 'text/plain';
    
    const response = await drive.files.export({
      fileId,
      mimeType: exportMimeType,
    }, { responseType: 'text' });
    
    return response.data as string;
  }

  // For other files, download binary and convert
  // Note: Full text extraction for PDFs would require additional libraries
  const response = await drive.files.get({
    fileId,
    alt: 'media',
  }, { responseType: 'arraybuffer' });

  // Return a placeholder for now - full PDF extraction would need pdf-parse
  return `[Binary content from file: ${metadata.data.name}]`;
}

// Get file metadata
export async function getFileMetadata(fileId: string) {
  const drive = await getGoogleDriveClient();
  
  const response = await drive.files.get({
    fileId,
    fields: 'id, name, mimeType, size, webViewLink, createdTime',
  });

  return response.data;
}

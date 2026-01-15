# Naver Search MCP HTTP Server

HTTP SSE wrapper for Naver Search MCP, compatible with Dify and other MCP clients.

## Deploy to Render

1. Fork this repository
2. Create new Web Service on Render
3. Set environment variables:
   - `NAVER_CLIENT_ID`
   - `NAVER_CLIENT_SECRET`
   - `PORT=10000`
4. Deploy!

## Environment Variables

- `NAVER_CLIENT_ID` - Your Naver API Client ID
- `NAVER_CLIENT_SECRET` - Your Naver API Client Secret
- `PORT` - Server port (default: 10000)

## Endpoints

- `GET /` - Service info
- `GET /health` - Health check
- `GET /sse` - SSE connection for MCP
- `POST /message?sessionId={id}` - Send message to MCP

## Usage with Dify

Add MCP server in Dify:
- Server URL: `https://your-app.onrender.com/sse`

## License

MIT
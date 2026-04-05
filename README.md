# pi-ddgs-search

Web search and content extraction extension for [pi](https://github.com/mariozechner/pi-coding-agent) using [ddgs](https://github.com/deedy5/ddgs) metasearch.

## Tools

### web_search

Search the web using multiple backends and get snippets from results.

| Parameter | Type | Required | Default | Description |
|-----------|------|:--------:|:-------:|-------------|
| `query` | string | ✅ | - | Search query |
| `max_results` | number | | 10 | Max results (1-50) |
| `region` | string | | - | Region code (e.g., `us-en`, `br-pt`) |
| `timelimit` | string | | - | Time filter: `d`, `w`, `m`, `y` |
| `backend` | string | | auto | Backend: `auto`, `duckduckgo`, `google`, `bing`, `wikipedia`, etc |

### extract_content

Extract full content from a URL.

| Parameter | Type | Required | Default | Description |
|-----------|------|:--------:|:-------:|-------------|
| `url` | string | ✅ | - | URL to extract |
| `format` | string | | text_markdown | Format: `text_markdown`, `text_plain`, `text_rich` |

## Installation

### 1. Install ddgs

```bash
pip install ddgs
# or
pipx install ddgs
# or
uv tool install ddgs
```

### 2. Install the extension

```bash
pi install git:github.com/monteirojuan/pi-ddgs-search
# or
pi install https://github.com/monteirojuan/pi-ddgs-search
```

## Usage

The tools work together: use `web_search` to find relevant URLs, then `extract_content` to get full page content.

```
Search for "TypeScript generics tutorial"
```

```
Extract content from https://docs.python.org/3/library/asyncio.html
```

## License

MIT

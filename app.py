import os
import time
import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

# Constants
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
ATOM_NS = {"atom": "http://www.w3.org/2005/Atom"}
CACHE_DURATION = 300  # Cache duration in seconds (5 minutes)

# In-memory cache
_cache = {
    "data": None,
    "timestamp": 0
}

def fetch_and_parse_feed():
    """Fetches the official BigQuery release notes XML feed and parses it into JSON."""
    try:
        req = urllib.request.Request(
            FEED_URL,
            headers={
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            }
        )
        # 10 second timeout for responsiveness
        with urllib.request.urlopen(req, timeout=10) as response:
            xml_data = response.read()
            
        root = ET.fromstring(xml_data)
        entries = []
        
        for entry_elem in root.findall('atom:entry', ATOM_NS):
            id_elem = entry_elem.find('atom:id', ATOM_NS)
            title_elem = entry_elem.find('atom:title', ATOM_NS)
            updated_elem = entry_elem.find('atom:updated', ATOM_NS)
            content_elem = entry_elem.find('atom:content', ATOM_NS)
            
            # Extract link
            link_href = ""
            for link_elem in entry_elem.findall('atom:link', ATOM_NS):
                if link_elem.get('rel') == 'alternate' or not link_elem.get('rel'):
                    link_href = link_elem.get('href', '')
                    break
                    
            entry_id = id_elem.text if id_elem is not None else ""
            title = title_elem.text if title_elem is not None else ""
            updated = updated_elem.text if updated_elem is not None else ""
            content = content_elem.text if content_elem is not None else ""
            
            entries.append({
                "id": entry_id,
                "title": title,
                "updated": updated,
                "link": link_href,
                "content": content
            })
            
        return entries, None
    except Exception as e:
        return [], str(e)

def get_release_notes(bypass_cache=False):
    """Retrieves release notes, utilizing cache or falling back to cache if network request fails."""
    global _cache
    now = time.time()
    
    if bypass_cache or _cache["data"] is None or (now - _cache["timestamp"]) > CACHE_DURATION:
        data, err = fetch_and_parse_feed()
        if err:
            # Fallback to cache if request fails but we have stale cached data
            if _cache["data"] is not None:
                return _cache["data"], f"Failed to fetch updates ({err}). Showing cached version."
            return [], err
        
        _cache["data"] = data
        _cache["timestamp"] = now
        return data, None
        
    return _cache["data"], None

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/release-notes")
def api_release_notes():
    # Allow client to force refresh
    force_refresh = request.args.get("refresh", "false").lower() == "true"
    data, err = get_release_notes(bypass_cache=force_refresh)
    
    if err and not data:
        return jsonify({"success": False, "error": err}), 500
        
    return jsonify({
        "success": True,
        "data": data,
        "warning": err,  # Included if we had a warning/fallback
        "cached_at": _cache["timestamp"]
    })

if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5050)

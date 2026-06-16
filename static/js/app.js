// State variables
let releaseNotes = [];
let activeFilter = 'all';
let searchQuery = '';

// DOM Elements
const refreshBtn = document.getElementById('refresh-btn');
const refreshIcon = refreshBtn.querySelector('.refresh-icon');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search');
const filterPills = document.querySelectorAll('.filter-pill');
const statusBanner = document.getElementById('status-banner');
const statusMessage = document.getElementById('status-message');
const closeBannerBtn = document.getElementById('close-banner');
const notesContainer = document.getElementById('notes-container');
const loadingState = document.getElementById('loading-state');
const errorState = document.getElementById('error-state');
const errorMessage = document.getElementById('error-message');
const retryBtn = document.getElementById('retry-btn');
const emptyState = document.getElementById('empty-state');
const resetFiltersBtn = document.getElementById('reset-filters-btn');
const themeCheckbox = document.getElementById('theme-checkbox');
const exportCsvBtn = document.getElementById('export-csv-btn');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    fetchReleaseNotes();
    setupEventListeners();
});

// Load persistent theme preference
function initTheme() {
    const savedTheme = localStorage.getItem('theme') || 'dark';
    if (savedTheme === 'light') {
        document.body.classList.add('light-theme');
        if (themeCheckbox) themeCheckbox.checked = true;
    } else {
        document.body.classList.remove('light-theme');
        if (themeCheckbox) themeCheckbox.checked = false;
    }
}

// Setup event handlers
function setupEventListeners() {
    refreshBtn.addEventListener('click', () => fetchReleaseNotes(true));
    retryBtn.addEventListener('click', () => fetchReleaseNotes(true));
    
    // Theme Switch
    if (themeCheckbox) {
        themeCheckbox.addEventListener('change', () => {
            if (themeCheckbox.checked) {
                document.body.classList.add('light-theme');
                localStorage.setItem('theme', 'light');
            } else {
                document.body.classList.remove('light-theme');
                localStorage.setItem('theme', 'dark');
            }
        });
    }

    // Export CSV
    if (exportCsvBtn) {
        exportCsvBtn.addEventListener('click', exportToCSV);
    }

    // Copy card button click handler (delegated)
    notesContainer.addEventListener('click', (e) => {
        const copyBtn = e.target.closest('.copy-card-btn');
        if (copyBtn) {
            const noteId = copyBtn.dataset.id;
            copyCardToClipboard(noteId);
        }
    });

    // Search input
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        clearSearchBtn.style.display = searchQuery ? 'block' : 'none';
        applyFilters();
    });
    
    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        applyFilters();
        searchInput.focus();
    });
    
    // Filters selector
    filterPills.forEach(pill => {
        pill.addEventListener('click', () => {
            filterPills.forEach(p => {
                p.classList.remove('active');
                p.setAttribute('aria-checked', 'false');
            });
            pill.classList.add('active');
            pill.setAttribute('aria-checked', 'true');
            activeFilter = pill.dataset.filter;
            applyFilters();
        });
    });

    // Reset filters
    resetFiltersBtn.addEventListener('click', resetFilters);
    
    // Status banner close
    closeBannerBtn.addEventListener('click', () => {
        statusBanner.classList.add('hidden');
    });

    // Floating text selection popover
    document.addEventListener('mouseup', handleTextSelection);
    document.addEventListener('keyup', handleTextSelection);
    document.addEventListener('mousedown', (e) => {
        if (selectionBubble && !e.target.closest('#selection-tweet-bubble')) {
            hideSelectionBubble();
        }
    });
}

// Fetch data from API
async function fetchReleaseNotes(forceRefresh = false) {
    showState(loadingState);
    statusBanner.classList.add('hidden');
    
    if (forceRefresh) {
        refreshIcon.classList.add('spinning');
        refreshBtn.disabled = true;
    }
    
    try {
        const url = `/api/release-notes${forceRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        const result = await response.json();
        
        if (!response.ok || !result.success) {
            throw new Error(result.error || `HTTP error! Status: ${response.status}`);
        }
        
        releaseNotes = result.data || [];
        
        // Show fallback/warning banner if needed
        if (result.warning) {
            statusMessage.textContent = result.warning;
            statusBanner.classList.remove('hidden');
        }
        
        if (releaseNotes.length === 0) {
            showState(emptyState);
        } else {
            showState(notesContainer);
            renderNotes();
        }
    } catch (error) {
        console.error('Error fetching release notes:', error);
        errorMessage.textContent = error.message || 'Check your server logs or connection.';
        showState(errorState);
    } finally {
        if (forceRefresh) {
            refreshIcon.classList.remove('spinning');
            refreshBtn.disabled = false;
        }
    }
}

// Show/Hide page states helper
function showState(visibleElement) {
    loadingState.classList.add('hidden');
    errorState.classList.add('hidden');
    emptyState.classList.add('hidden');
    notesContainer.classList.add('hidden');
    
    visibleElement.classList.remove('hidden');
}

// Reset filters back to default
function resetFilters() {
    searchInput.value = '';
    searchQuery = '';
    clearSearchBtn.style.display = 'none';
    
    filterPills.forEach(p => p.classList.remove('active'));
    const allPill = Array.from(filterPills).find(p => p.dataset.filter === 'all');
    if (allPill) {
        allPill.classList.add('active');
        allPill.setAttribute('aria-checked', 'true');
    }
    
    activeFilter = 'all';
    applyFilters();
}

// Apply current filters & search query
function applyFilters() {
    const cards = document.querySelectorAll('.release-card');
    let totalVisible = 0;
    
    cards.forEach(card => {
        const updateItems = card.querySelectorAll('.update-item');
        let cardHasMatch = false;
        
        updateItems.forEach(item => {
            const category = item.dataset.category || '';
            const bodyText = item.querySelector('.update-body').textContent.toLowerCase();
            
            const categoryMatches = (activeFilter === 'all' || category.includes(activeFilter));
            const searchMatches = (!searchQuery || bodyText.includes(searchQuery));
            
            if (categoryMatches && searchMatches) {
                item.classList.remove('hidden');
                cardHasMatch = true;
            } else {
                item.classList.add('hidden');
            }
        });
        
        if (cardHasMatch) {
            card.classList.remove('hidden');
            totalVisible++;
        } else {
            card.classList.add('hidden');
        }
    });
    
    if (totalVisible === 0) {
        showState(emptyState);
    } else {
        showState(notesContainer);
    }
}

// Render list of release note cards
function renderNotes() {
    notesContainer.innerHTML = '';
    
    releaseNotes.forEach(note => {
        const card = document.createElement('article');
        card.className = 'release-card';
        
        const contentHtml = parseAndFormatContent(note.content, note.link);
        
        card.innerHTML = `
            <div class="release-card-header">
                <h2 class="release-date">${note.title}</h2>
                <div class="release-actions">
                    <button class="copy-card-btn" data-id="${note.id}" title="Copy all notes for this date">
                        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                        </svg>
                        <span>Copy</span>
                    </button>
                    <a href="${note.link}" target="_blank" rel="noopener noreferrer" class="release-link" title="Open official GCP release notes">
                        <span>Docs</span>
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                            <polyline points="15 3 21 3 21 9"></polyline>
                            <line x1="10" y1="14" x2="21" y2="3"></line>
                        </svg>
                    </a>
                </div>
            </div>
            <div class="release-card-body">
                ${contentHtml}
            </div>
        `;
        
        notesContainer.appendChild(card);
    });
    
    // Re-apply any active filters
    applyFilters();
}

// Parses daily update HTML block and inserts Tweet buttons & badges
function parseAndFormatContent(contentHtml, entryLink) {
    const div = document.createElement('div');
    div.innerHTML = contentHtml;
    
    const children = Array.from(div.children);
    if (children.length === 0) {
        return `<div class="raw-content">${contentHtml}</div>`;
    }
    
    let currentGroup = null;
    const groups = [];
    
    children.forEach(child => {
        const tagName = child.tagName;
        if (tagName === 'H3' || tagName === 'H4' || tagName === 'H2') {
            if (currentGroup) {
                groups.push(currentGroup);
            }
            currentGroup = {
                title: child.textContent.trim(),
                elements: []
            };
        } else {
            if (!currentGroup) {
                currentGroup = {
                    title: 'Update',
                    elements: []
                };
            }
            currentGroup.elements.push(child.outerHTML);
        }
    });
    
    if (currentGroup) {
        groups.push(currentGroup);
    }
    
    if (groups.length === 0) {
        return `<div class="raw-content">${contentHtml}</div>`;
    }
    
    return groups.map(group => {
        const badgeClass = getBadgeClass(group.title);
        const combinedHtml = group.elements.join('');
        
        // Strip HTML tags for clean text tweet
        const tempTextDiv = document.createElement('div');
        tempTextDiv.innerHTML = combinedHtml;
        const cleanText = tempTextDiv.textContent || tempTextDiv.innerText || "";
        
        // Formulate tweet URL and content
        const tweetText = `BigQuery [${group.title}]: ${cleanText.trim()}`;
        const encodedText = encodeURIComponent(truncateString(tweetText, 230));
        const tweetUrl = encodeURIComponent(entryLink);
        const tweetIntentUrl = `https://twitter.com/intent/tweet?text=${encodedText}&url=${tweetUrl}&hashtags=BigQuery,GCP`;
        
        return `
            <div class="update-item" data-category="${group.title.toLowerCase()}">
                <div class="update-header">
                    <span class="category-badge ${badgeClass}">${group.title}</span>
                    <a href="${tweetIntentUrl}" target="_blank" rel="noopener noreferrer" class="tweet-item-btn" title="Tweet this update">
                        <svg class="x-logo-svg" viewBox="0 0 24 24">
                            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                        </svg>
                        <span>Tweet</span>
                    </a>
                </div>
                <div class="update-body">${combinedHtml}</div>
            </div>
        `;
    }).join('');
}

// Maps type categories to specific color styles
function getBadgeClass(title) {
    const lower = title.toLowerCase();
    if (lower.includes('feature')) return 'badge-feature';
    if (lower.includes('change')) return 'badge-changed';
    if (lower.includes('deprecat')) return 'badge-deprecated';
    if (lower.includes('issue') || lower.includes('know')) return 'badge-issue';
    return 'badge-default';
}

// Helper to truncate text to fit inside Twitter limit
function truncateString(str, length) {
    if (str.length <= length) return str;
    return str.substring(0, length - 3) + '...';
}

// --- Text Selection Tweet Bubble Logic ---
let selectionBubble = null;

function createSelectionBubble() {
    const bubble = document.createElement('button');
    bubble.id = 'selection-tweet-bubble';
    bubble.className = 'selection-bubble hidden';
    bubble.setAttribute('aria-label', 'Tweet selected text');
    bubble.innerHTML = `
        <svg viewBox="0 0 24 24" class="bubble-x-icon">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
        </svg>
        <span>Tweet Selection</span>
    `;
    document.body.appendChild(bubble);
    
    bubble.addEventListener('click', () => {
        const selectedText = window.getSelection().toString().trim();
        if (selectedText) {
            const tweetText = `BigQuery Update: "${selectedText}"`;
            const encodedText = encodeURIComponent(truncateString(tweetText, 240));
            // Find if there is an active link or use page url
            const selection = window.getSelection();
            let linkUrl = window.location.href;
            
            // Try to find the closest official link context if selected inside a card
            if (selection.rangeCount > 0) {
                const node = selection.getRangeAt(0).startContainer.parentElement;
                const card = node.closest('.release-card');
                if (card) {
                    const releaseLink = card.querySelector('.release-link');
                    if (releaseLink) linkUrl = releaseLink.href;
                }
            }
            
            const tweetUrl = encodeURIComponent(linkUrl);
            const url = `https://twitter.com/intent/tweet?text=${encodedText}&url=${tweetUrl}&hashtags=BigQuery,GCP`;
            window.open(url, '_blank', 'noopener,noreferrer');
        }
        hideSelectionBubble();
    });
    
    selectionBubble = bubble;
}

function handleTextSelection(e) {
    if (e.target.closest('#selection-tweet-bubble')) return;
    
    setTimeout(() => {
        const selection = window.getSelection();
        const selectedText = selection.toString().trim();
        
        // Show bubble only if we selected a decent snippet of text
        if (!selectedText || selectedText.length < 8) {
            hideSelectionBubble();
            return;
        }
        
        if (selection.rangeCount === 0) return;
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        
        // Guard against zero-sized selection rects
        if (rect.width === 0 || rect.height === 0) {
            hideSelectionBubble();
            return;
        }
        
        if (!selectionBubble) {
            createSelectionBubble();
        }
        
        selectionBubble.classList.remove('hidden');
        // Trigger rendering of layout for size measurement
        selectionBubble.classList.add('visible');
        
        const bubbleWidth = selectionBubble.offsetWidth;
        const bubbleHeight = selectionBubble.offsetHeight;
        
        // Math to center the bubble above the selected text area
        const top = rect.top + window.scrollY - bubbleHeight - 12;
        const left = rect.left + window.scrollX + (rect.width / 2) - (bubbleWidth / 2);
        
        selectionBubble.style.top = `${top}px`;
        selectionBubble.style.left = `${left}px`;
    }, 15);
}

function hideSelectionBubble() {
    if (selectionBubble) {
        selectionBubble.classList.remove('visible');
        selectionBubble.classList.add('hidden');
    }
}

// Copy card text contents to Clipboard
function copyCardToClipboard(noteId) {
    const note = releaseNotes.find(n => n.id === noteId);
    if (!note) return;
    
    // Parse the HTML content to plain text
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = note.content;
    
    // Format headers and list items nicely for plain text copy
    const children = Array.from(tempDiv.children);
    let formattedText = `BigQuery Release Notes - ${note.title}\nSource: ${note.link}\n\n`;
    
    let currentHeader = '';
    children.forEach(child => {
        const tagName = child.tagName;
        if (tagName === 'H3' || tagName === 'H4' || tagName === 'H2') {
            currentHeader = child.textContent.trim().toUpperCase();
            formattedText += `[${currentHeader}]\n`;
        } else {
            // Strip HTML but keep spacing
            let text = child.textContent || child.innerText || "";
            text = text.replace(/\s+/g, ' ').trim();
            if (text) {
                formattedText += `${text}\n\n`;
            }
        }
    });

    navigator.clipboard.writeText(formattedText.trim())
        .then(() => showToast('Release notes copied to clipboard!'))
        .catch(err => {
            console.error('Failed to copy text: ', err);
            showToast('Failed to copy. Please highlight and copy manually.');
        });
}

// Export parsed notes into a CSV file download
function exportToCSV() {
    if (releaseNotes.length === 0) {
        showToast('No release notes available to export.');
        return;
    }
    
    let csvContent = 'Date,Type,Description,Link\n';
    
    releaseNotes.forEach(note => {
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = note.content;
        
        const children = Array.from(tempDiv.children);
        let currentType = 'Update';
        let currentDescElements = [];
        
        const rows = [];
        
        children.forEach(child => {
            const tagName = child.tagName;
            if (tagName === 'H3' || tagName === 'H4' || tagName === 'H2') {
                if (currentDescElements.length > 0) {
                    rows.push({
                        date: note.title,
                        type: currentType,
                        description: cleanTextForCSV(currentDescElements.join(' ')),
                        link: note.link
                    });
                    currentDescElements = [];
                }
                currentType = child.textContent.trim();
            } else {
                currentDescElements.push(child.textContent || child.innerText || "");
            }
        });
        
        // Push final group
        if (currentDescElements.length > 0 || rows.length === 0) {
            rows.push({
                date: note.title,
                type: currentType,
                description: cleanTextForCSV(currentDescElements.join(' ') || tempDiv.textContent || ""),
                link: note.link
            });
        }
        
        rows.forEach(row => {
            csvContent += `"${row.date}","${row.type}","${row.description}","${row.link}"\n`;
        });
    });
    
    // Create download trigger
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `bigquery_release_notes_${new Date().toISOString().slice(0,10)}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    showToast('Exported release notes to CSV successfully!');
}

function cleanTextForCSV(text) {
    return text
        .replace(/\s+/g, ' ')  // Collapse whitespace
        .replace(/"/g, '""')   // Escape double quotes
        .trim();
}

// Display temporary toast notifications
let toastTimeout = null;
function showToast(message) {
    let toast = document.getElementById('toast-notification');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'toast-notification';
        toast.className = 'toast-container';
        document.body.appendChild(toast);
    }
    
    toast.textContent = message;
    toast.classList.add('visible');
    
    if (toastTimeout) {
        clearTimeout(toastTimeout);
    }
    
    toastTimeout = setTimeout(() => {
        toast.classList.remove('visible');
    }, 3000);
}

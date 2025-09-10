const browserAPI = (typeof browser !== 'undefined' ? browser : chrome);

// 全局变量
let isShortcutEnabled = true;

// 默认提示词列表
const DEFAULT_PROMPTS = [
  { 
    id: 'fix_grammar', 
    title: 'Fix spelling and grammar', 
    prompt: 'Fix the spelling and grammar. Return only the corrected text without quotes, explanations, or additional text. Maintain the same language as the input text:' 
  },
  { 
    id: 'improve_writing', 
    title: 'Improve writing', 
    prompt: 'Enhance the following text to improve clarity and flow. Return only the improved text without quotes, explanations, or additional text. Maintain the same language as the input text:' 
  },
  { 
    id: 'make_professional', 
    title: 'Make more professional', 
    prompt: 'Rewrite the text in a formal, professional tone. Return only the rewritten text without quotes, explanations, or additional text. Maintain the same language as the input text:' 
  },
  { 
    id: 'simplify', 
    title: 'Simplify text', 
    prompt: 'Simplify this text using simpler words and shorter sentences. Return only the simplified text without quotes, explanations, or additional text. Maintain the same language as the input text:' 
  },
  { 
    id: 'summarize', 
    title: 'Summarize text', 
    prompt: 'Provide a concise summary. Return only the summary without quotes, explanations, or additional text. Maintain the same language as the input text:' 
  },
  { 
    id: 'expand', 
    title: 'Expand text', 
    prompt: 'Elaborate on this text with more details and examples. Return only the expanded text without quotes, explanations, or additional text. Maintain the same language as the input text:' 
  },
  { 
    id: 'bullet_points', 
    title: 'Convert to bullet points', 
    prompt: 'Convert this text into bullet points. Return only the bullet-point list without quotes, explanations, or additional text. Maintain the same language as the input text:' 
  }
];

// 添加快捷键监听
document.addEventListener('keydown', async (event) => {
  // 检查是否按下 Ctrl+L (Windows) 或 Command+L (Mac)
  if ((event.ctrlKey || event.metaKey) && event.key === 'l') {
    event.preventDefault(); // 阻止默认行为

    // Get the active element before selection handling
    const activeElement = document.activeElement;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
      return; // 如果没有选区，直接返回
    }

    const selectedText = selection.toString().trim();
    if (!selectedText) {
      return; // 如果没有选中文本，直接返回
    }

    // Store the selection range for later use
    const range = selection.getRangeAt(0);

    // 获取所有提示词（默认+自定义）
    const { customPrompts = [] } = await browserAPI.storage.sync.get('customPrompts');
    const allPrompts = [...DEFAULT_PROMPTS, ...customPrompts];
    
    // 创建并显示弹出菜单 - 传入当前活动元素和选区
    showPromptMenu(selectedText, allPrompts, activeElement, range);
    
  }
});

// Listen for messages from the background script
browserAPI.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('[SCRAMBLE] Received message:', request);
  
  // Add support for ping message
  if (request.action === 'ping') {
    sendResponse({ success: true });
    return;
  }
  
  if (request.action === 'enhanceText') {
    console.log('[SCRAMBLE] Clicked menu item:', request.title, 'with id:', request.promptId); // 添加日志
    enhanceSelectedText(request.promptId, request.selectedText)
      .then(enhancedText => {
        replaceSelectedText(enhancedText);
        sendResponse({ success: true });
      })
      .catch(error => {
        console.error('Error enhancing text:', error);
        showErrorNotification(error.message);
        sendResponse({ success: false, error: error.message });
      });
    return true; // Indicates that the response is asynchronous
  }
});

// Function to enhance selected text
async function enhanceSelectedText(promptId, selectedText) {
  console.log('[SCRAMBLE] Selected text:', promptId, selectedText);
  try {
    const response = await browserAPI.runtime.sendMessage({
      action: 'enhanceText',
      promptId: promptId,
      selectedText: selectedText,
    });
    console.log('[SCRAMBLE] Response:', response);

    if (response.success) {
      return response.enhancedText;
    } else {
      throw new Error(response.error || 'Unknown error occurred');
    }
  } catch (error) {
    console.error('Error in enhanceSelectedText:', error);
    throw error;
  }
}

// Function to replace the selected text with enhanced text
function replaceSelectedText(enhancedText, activeElement, range) {
  console.log('[SCRAMBLE] activeElement:', activeElement);
  console.log('[SCRAMBLE] activeElement.tagName:', activeElement?.tagName);
  console.log('[SCRAMBLE] activeElement.type:', activeElement?.type);

  // Handle text inputs and contenteditable divs
  if (activeElement) {
    if (activeElement.tagName === 'INPUT' && activeElement.type === 'text') {
      // Handle regular text inputs
      const start = activeElement.selectionStart;
      const end = activeElement.selectionEnd;
      const text = activeElement.value || '';

      console.log('[SCRAMBLE] Replacing text in input:', text, 'from', start, 'to', end, 'with', enhancedText);
      activeElement.value = text.substring(0, start) + enhancedText + text.substring(end);
      
      // Trigger input event for compatibility with reactive frameworks
      const inputEvent = new Event('input', { bubbles: true });
      activeElement.dispatchEvent(inputEvent);
      
      // Trigger change event
      const changeEvent = new Event('change', { bubbles: true });
      activeElement.dispatchEvent(changeEvent);
    } else if (activeElement.tagName === 'DIV') {
      // Handle div elements
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        range.deleteContents();
        range.insertNode(document.createTextNode(enhancedText));
        
        // Trigger input event for contenteditable divs
        const inputEvent = new Event('input', { bubbles: true });
        activeElement.dispatchEvent(inputEvent);
      }
    }
  } else if (activeElement?.hasAttribute('contenteditable') || range) {
    // Handle contenteditable elements and regular text selections
    console.log('[SCRAMBLE] Replacing text in contenteditable or normal text');
    if (!range) {
      const selection = window.getSelection();
      range = selection.getRangeAt(0);
    }
    range.deleteContents();
    range.insertNode(document.createTextNode(enhancedText));
  }

  // Clear selection
  const selection = window.getSelection();
  selection.removeAllRanges();
}

// Function to show error notification
function showErrorNotification(message) {
  const notification = document.createElement('div');
  notification.textContent = `Error: ${message}`;
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background-color: #ff4444;
    color: white;
    padding: 10px;
    border-radius: 5px;
    z-index: 9999;
    box-shadow: 0 2px 5px rgba(0,0,0,0.2);
  `;
  document.body.appendChild(notification);
  setTimeout(() => {
    notification.remove();
  }, 5000);
}

// Function to show the prompt selection menu
function showPromptMenu(selectedText, prompts, activeElement, selectionRange) {
  // 移除任何现有的菜单
  const existingMenu = document.getElementById('scramble-menu');
  if (existingMenu) {
    existingMenu.remove();
  }

  // 创建菜单容器
  const menu = document.createElement('div');
  menu.id = 'scramble-menu';
  menu.style.cssText = `
    position: fixed;
    background: white;
    border: 1px solid #ccc;
    border-radius: 5px;
    box-shadow: 0 2px 10px rgba(0,0,0,0.1);
    padding: 5px 0;
    z-index: 10000;
    max-height: 300px;
    overflow-y: auto;
    font-family: Arial, sans-serif;
    font-size: 14px;
  `;

  // 根据选中文本的位置定位菜单
  const rect = selectionRange ? selectionRange.getBoundingClientRect() : 
               window.getSelection().getRangeAt(0).getBoundingClientRect();
  
  // 设置菜单位置
  menu.style.left = `${rect.left + window.scrollX}px`;
  menu.style.top = `${rect.bottom + window.scrollY + 5}px`; // 在文本下方5px处

  // 添加菜单项
  prompts.forEach(prompt => {
    const item = document.createElement('div');
    item.textContent = prompt.title;
    item.style.cssText = `
      padding: 8px 20px;
      cursor: pointer;
      white-space: nowrap;
      &:hover {
        background-color: #f0f0f0;
      }
    `;

    item.addEventListener('click', async () => {
      menu.remove(); // 关闭菜单
      console.log('[SCRAMBLE] Clicked menu item:', prompt.title, 'with id:', prompt.id); // 添加日志
      
      // Restore selection if needed
      if (selectionRange) {
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(selectionRange);
      }
      
      enhanceSelectedText(prompt.id, selectedText)
        .then(enhancedText => {
          console.log('[SCRAMBLE] Enhanced text:', enhancedText);
          replaceSelectedText(enhancedText, activeElement, selectionRange);
        })
        .catch(error => {
          console.error('Error enhancing text:', error);
          showErrorNotification(error.message);
        });
    });

    menu.appendChild(item);
  });

  // 点击外部关闭菜单
  const closeMenu = (e) => {
    if (!menu.contains(e.target)) {
      menu.remove();
      document.removeEventListener('click', closeMenu);
    }
  };
  
  // 延迟添加事件监听器，避免立即触发
  requestAnimationFrame(() => {
    document.addEventListener('click', closeMenu);
  });

  document.body.appendChild(menu);

  // 确保菜单完全在视口内
  const menuRect = menu.getBoundingClientRect();
  if (menuRect.right > window.innerWidth) {
    menu.style.left = `${window.innerWidth - menuRect.width - 10}px`;
  }
  if (menuRect.bottom > window.innerHeight) {
    menu.style.top = `${rect.top + window.scrollY - menuRect.height - 5}px`;
  }
}

// 初始化
console.log('[SCRAMBLE] Content script loaded');
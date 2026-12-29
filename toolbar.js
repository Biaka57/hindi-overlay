chrome.action.onClicked.addListener(async tab => {
  try {
    await chrome.tabs.sendMessage(tab.id, "toggle-controls");
  } catch {
    await chrome.action.setBadgeText({tabId:tab.id,text:"YT"});
    await chrome.action.setTitle({tabId:tab.id,title:"Open or reload a YouTube watch page"});
  }
});

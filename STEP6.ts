// 型定義
interface ChatMessage {
  id:string;
  username:string;
  message:string;
  time:string;
  read:boolean;
}
// DOM宣言
const messageEl = document.getElementById('messages') as HTMLElement;
const chatForm = document.getElementById('chatform') as HTMLFormElement;
const userNameInput = document.getElementById('username') as HTMLInputElement;
const messageInput = document.getElementById('messageinput') as HTMLInputElement;
const typingEl = document.getElementById("typing-indicator") as HTMLElement;

// チャンネルを作る(BroadcastChannel APIを使用してサーバー不要のチャットを作成)
const channel = new BroadcastChannel("chat_channel");

//LocalStorage（読み込みをするため）
let messagesBox: ChatMessage[] = JSON.parse(localStorage.getItem('chat_messages') || "[]");

let currentUser = "";

// ページ読み込み時に前回のユーザー名を復元
const savedUser = localStorage.getItem("chat_username");
if (savedUser) {
  currentUser = savedUser;
  userNameInput.value = savedUser;
}

// 表示用のHTML要素を作成
const displayMessage = (msg: ChatMessage): void => {
  const msgEl = document.createElement("div");

  // 自分のメッセージかどうかを比較して判定する
  const isMine = msg.username === currentUser; // メッセージを送ったユーザーが自分ならtrueにする

  // 自分か相手かのメッセージでクラスを切り替える
  msgEl.className = isMine ? 'message mine' : 'message other';
  
  // ✅の既読マークがつくようにする処理
  const readMark = isMine
    ? `<span class="read-mark">${msg.read ? "✅" : ""}</span>`
    : "";
  
//HTMLに直接挿入する処理
  msgEl.innerHTML = `
    <div class="bubble">
      <strong>${msg.username}：</strong>
      ${msg.message}
      <span class="time">(${msg.time})</span>
      ${readMark}
      ${isMine ? '<button class="delete-btn">🗑️</button>' : ""}
    </div>
  `;
  
  // 表示欄に追加する動作
  messageEl.appendChild(msgEl);
  
  // メッセージを追加後 スクロール位置を自動で一番下に行く動作
  messageEl.scrollTop = messageEl.scrollHeight;

  // 自分のメッセージにだけ削除機能を追加する
  const deleteBtn = msgEl.querySelector(".delete-btn") as HTMLButtonElement | null;
  if (deleteBtn) {
    deleteBtn.addEventListener("click", () => {
      if (confirm("このメッセージを削除しますか？")) {
        messagesBox = messagesBox.filter((m) => m.id !== msg.id);
        localStorage.setItem("chat_messages", JSON.stringify(messagesBox));
        msgEl.remove();

        // 他タブにも削除通知を送る
        channel.postMessage({ type: "delete", id: msg.id });
      }
    });
  }
};

// メッセージ全体を読み込み処理
const loadMessages = (): void => {
  messageEl.innerHTML = "";
  messagesBox.forEach((msg) => displayMessage(msg));
};

//インジケーターを表示させる、入力中か判断
let typingTimeout: number | null = null;
messageInput.addEventListener('input', () => {
  if (!currentUser) return;
  
  // 他タブに「入力中」を送信
  channel.postMessage({type: "typing", username: currentUser});
  
  // 一定時間入力が止まったら「停止」を送信
  if (typingTimeout) clearTimeout(typingTimeout);
  typingTimeout = window.setTimeout(() => {
    channel.postMessage({type: "stop_typing", username: currentUser});
  }, 2500);
});

// 送信ボタンを押す処理、押したらデフォルトに戻す
chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  
  // 入力された名前を保持
  currentUser = userNameInput.value.trim();
  
  // 入力された名前をローカルストレージに保存しておく
  localStorage.setItem("chat_username", currentUser);
  //名前とメッセージを入れたときに、名前化メッセージがないなら送信できないようにする
  const username = currentUser;
  const message = messageInput.value.trim();
  if(!username || !message) return;
  
  // 送信メッセージをオブジェクト化してまとめて送信できるように
  const msgData: ChatMessage = {
    id: crypto.randomUUID(),
    username,
    message,
    time: new Date().toLocaleTimeString(),
    read: false,
  };
  
  // オブジェクト化した送信メッセージを自身の画面でも見れるようにする
  displayMessage(msgData);
  
  // ほかのタブにも送信できるようにする
  channel.postMessage(msgData);
  
  // 保存 & 共有ができるように
  messagesBox.push(msgData);
  localStorage.setItem("chat_messages", JSON.stringify(messagesBox));
  
  // 送信後に入力欄の中身を"空"に書き換える
  messageInput.value = "";
});


// 他のタブからのメッセージ受信できるようにする
channel.onmessage = (e) => {
  const data = e.data;

  // 削除イベント、自分のメッセージか判断して自分のものであれば削除ボタンを追加
  if (data.type === "delete") {
    const target = messagesBox.find((m) => m.id === data.id);
    if (target) {
      messagesBox = messagesBox.filter((m) => m.id !== data.id);
      localStorage.setItem("chat_messages", JSON.stringify(messagesBox));
      loadMessages();
    }
    return;
  }

  // 入力中のイベント、相手の入力であればインジケーターを出す
  if (data.type === "typing") {
    if (data.username !== currentUser) {
      typingEl.textContent = `${data.username} さんが入力中...`;
      typingEl.style.opacity = "1";
    }
    return;
  }

  // 入力終了のイベント
  if (data.type === "stop_typing") {
    typingEl.style.opacity = "0";
    return;
  }

   //  既読イベントを受け取る
  if (data.type === "read") {
    const target = messagesBox.find((m) => m.id === data.id);
    if (target && target.username === currentUser) {
      target.read = true;
      localStorage.setItem("chat_messages", JSON.stringify(messagesBox));
      loadMessages(); 
    }
    return;
  }
  
  // メッセージを受け取ったらユーザーを判別して履歴に追加する
  const msgData = data as ChatMessage;
  if (msgData.username !== currentUser) {
    displayMessage(msgData);
    messagesBox.push(msgData);
  localStorage.setItem("chat_messages", JSON.stringify(messagesBox));
    
     // 相手から届いたメッセージを既読にする
    channel.postMessage({ type: "read", id: msgData.id });
  }
};

// ページ読み込み時に過去のメッセージを表示
loadMessages();

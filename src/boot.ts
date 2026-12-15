import("./main").catch((err) => {
  console.error("Unable to start VanOnline", err);
  const panel = document.getElementById("app")!;
  panel.innerHTML =
    '<div style="color:white;background:#04132b;padding:2rem">VanOnline could not load. Check the local server. <button>Retry</button></div>';
  panel.querySelector("button")!.onclick = () => location.reload();
});

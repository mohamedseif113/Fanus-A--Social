export default function GlobalNotFound() {
  return (
    <html lang="tr">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          background: "#f7f4ef",
          color: "#2b241c",
        }}
      >
        <main style={{ maxWidth: 420, padding: 24 }}>
          <h1 style={{ fontSize: 28, margin: "0 0 8px" }}>Sayfa bulunamadı</h1>
          <p style={{ margin: "0 0 16px", lineHeight: 1.6 }}>
            Page not found. This address is not part of FANUS AI.
          </p>
          <a href="/tr" style={{ color: "#8a5a2a" }}>
            Kontrol paneli
          </a>
        </main>
      </body>
    </html>
  );
}

package main

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/rand"
	"crypto/subtle"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"image/png"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

//go:embed public
var assets embed.FS

const (
	version       = "0.1.0"
	maxPNGBytes   = 16 << 20
	maxPixels     = 4_000_000
	maxFrames     = 900
	exportTimeout = time.Hour
)

type exportOptions struct {
	Width  int    `json:"width"`
	Height int    `json:"height"`
	FPS    int    `json:"fps"`
	Frames int    `json:"frames"`
	Format string `json:"format"`
	Name   string `json:"name"`
	Alpha  bool   `json:"alpha"`
}

type limitedBuffer struct {
	mu sync.Mutex
	b  bytes.Buffer
}

func (b *limitedBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	n := len(p)
	if remain := (64 << 10) - b.b.Len(); remain > 0 {
		if remain < len(p) {
			p = p[:remain]
		}
		_, _ = b.b.Write(p)
	}
	return n, nil
}

func (b *limitedBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return strings.TrimSpace(b.b.String())
}

type exportJob struct {
	mu          sync.Mutex
	id          string
	opts        exportOptions
	filename    string
	path        string
	created     time.Time
	received    int
	state       string
	file        *os.File
	archive     *zip.Writer
	stdin       io.WriteCloser
	cmd         *exec.Cmd
	processDone chan error
	cancel      context.CancelFunc
	stderr      limitedBuffer
}

type appServer struct {
	mu         sync.Mutex
	jobs       map[string]*exportJob
	active     *exportJob
	token      string
	baseURL    string
	host       string
	tempDir    string
	ffmpegPath string
	formats    []string
	static     http.Handler
}

func randomID(size int) (string, error) {
	b := make([]byte, size)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func probeFFmpeg() (string, []string) {
	formats := []string{"png"}
	p, err := exec.LookPath("ffmpeg")
	if err != nil {
		return "", formats
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	out, err := exec.CommandContext(ctx, p, "-hide_banner", "-encoders").Output()
	if err != nil {
		return "", formats
	}
	encoders := map[string]bool{}
	for _, line := range strings.Split(string(out), "\n") {
		fields := strings.Fields(line)
		if len(fields) > 1 {
			encoders[fields[1]] = true
		}
	}
	if encoders["libx264"] {
		formats = append(formats, "mp4")
	}
	if encoders["prores_ks"] {
		formats = append(formats, "mov")
	}
	return p, formats
}

func newApp(host string) (*appServer, error) {
	token, err := randomID(32)
	if err != nil {
		return nil, err
	}
	tempDir, err := os.MkdirTemp("", "magic-effects-")
	if err != nil {
		return nil, err
	}
	public, err := fs.Sub(assets, "public")
	if err != nil {
		_ = os.RemoveAll(tempDir)
		return nil, err
	}
	ffmpegPath, formats := probeFFmpeg()
	return &appServer{
		jobs: make(map[string]*exportJob), token: token, host: host,
		baseURL: "http://" + host, tempDir: tempDir,
		ffmpegPath: ffmpegPath, formats: formats,
		static: http.FileServer(http.FS(public)),
	}, nil
}

func jsonResponse(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func apiError(w http.ResponseWriter, status int, message string) {
	jsonResponse(w, status, map[string]string{"error": message})
}

func (s *appServer) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cross-Origin-Resource-Policy", "same-origin")
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.Header().Set("X-Frame-Options", "DENY")
	w.Header().Set("Content-Security-Policy", "default-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; media-src 'self' blob: data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
	if r.Host != s.host {
		apiError(w, http.StatusForbidden, "Use the local URL printed by Magic Effects.")
		return
	}
	if strings.HasPrefix(r.URL.Path, "/api/") {
		w.Header().Set("Cache-Control", "no-store")
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			if r.Header.Get("Origin") != s.baseURL || subtle.ConstantTimeCompare([]byte(r.Header.Get("X-MFX-Token")), []byte(s.token)) != 1 {
				apiError(w, http.StatusForbidden, "Export requests must come from this Magic Effects window.")
				return
			}
		}
		s.api(w, r)
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		apiError(w, http.StatusMethodNotAllowed, "This resource is read-only.")
		return
	}
	s.static.ServeHTTP(w, r)
}

func (s *appServer) api(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path == "/api/config" && r.Method == http.MethodGet {
		jsonResponse(w, http.StatusOK, map[string]any{"token": s.token, "ffmpeg": s.ffmpegPath != "", "formats": s.formats, "version": version})
		return
	}
	if r.URL.Path == "/api/export/start" && r.Method == http.MethodPost {
		s.startExport(w, r)
		return
	}
	parts := strings.Split(strings.TrimPrefix(r.URL.Path, "/api/export/"), "/")
	if !strings.HasPrefix(r.URL.Path, "/api/export/") || len(parts) < 1 || len(parts[0]) != 32 {
		apiError(w, http.StatusNotFound, "Unknown local API route.")
		return
	}
	id := parts[0]
	if _, err := hex.DecodeString(id); err != nil {
		apiError(w, http.StatusNotFound, "Unknown export.")
		return
	}
	s.mu.Lock()
	j := s.jobs[id]
	s.mu.Unlock()
	if j == nil {
		apiError(w, http.StatusNotFound, "This export has expired or was cancelled.")
		return
	}
	if len(parts) == 1 && r.Method == http.MethodDelete {
		s.removeJob(j)
		jsonResponse(w, http.StatusOK, map[string]bool{"cancelled": true})
		return
	}
	if len(parts) == 2 {
		switch {
		case parts[1] == "frame" && r.Method == http.MethodPost:
			s.receiveFrame(w, r, j)
			return
		case parts[1] == "finish" && r.Method == http.MethodPost:
			s.finishExport(w, r, j)
			return
		case parts[1] == "download" && (r.Method == http.MethodGet || r.Method == http.MethodHead):
			s.download(w, r, j)
			return
		}
	}
	apiError(w, http.StatusMethodNotAllowed, "Unsupported export action or method.")
}

func (s *appServer) supports(format string) bool {
	for _, f := range s.formats {
		if f == format {
			return true
		}
	}
	return false
}

func safeName(name string) string {
	var b strings.Builder
	for _, c := range name {
		if b.Len() >= 64 {
			break
		}
		if (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '-' || c == '_' {
			b.WriteRune(c)
		} else if c == ' ' || c == '.' {
			b.WriteByte('-')
		}
	}
	clean := strings.Trim(b.String(), "-_")
	if clean == "" {
		return "magic-effects"
	}
	return clean
}

func (s *appServer) startExport(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	var opts exportOptions
	if err := dec.Decode(&opts); err != nil {
		apiError(w, http.StatusBadRequest, "Provide valid export settings.")
		return
	}
	if err := dec.Decode(new(any)); !errors.Is(err, io.EOF) {
		apiError(w, http.StatusBadRequest, "Provide one export settings object.")
		return
	}
	if opts.Width < 64 || opts.Width > 1920 || opts.Height < 64 || opts.Height > 1920 || opts.Width%2 != 0 || opts.Height%2 != 0 || opts.Width*opts.Height > maxPixels {
		apiError(w, http.StatusBadRequest, "Use even dimensions from 64 to 1920 pixels, with at most 4 million pixels per frame.")
		return
	}
	if opts.FPS != 30 || opts.Frames < 1 || opts.Frames > maxFrames {
		apiError(w, http.StatusBadRequest, "Exports use 30 fps and must contain 1 to 900 frames.")
		return
	}
	if !s.supports(opts.Format) {
		apiError(w, http.StatusBadRequest, "This format is unavailable. PNG sequences work without FFmpeg.")
		return
	}
	if opts.Format == "mp4" && opts.Alpha {
		apiError(w, http.StatusBadRequest, "MP4 does not carry alpha. Choose PNG or ProRes MOV for transparency.")
		return
	}
	id, err := randomID(16)
	if err != nil {
		apiError(w, http.StatusInternalServerError, "Could not create an export identifier.")
		return
	}
	s.mu.Lock()
	if s.active != nil {
		s.mu.Unlock()
		apiError(w, http.StatusConflict, "An export is already running. Finish or cancel it first.")
		return
	}
	extension := opts.Format
	if extension == "png" {
		extension = "zip"
	}
	j := &exportJob{id: id, opts: opts, filename: safeName(opts.Name) + "." + extension,
		path: filepath.Join(s.tempDir, id+"."+extension), created: time.Now(), state: "receiving"}
	if opts.Format == "png" {
		j.file, err = os.OpenFile(j.path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
		if err == nil {
			j.archive = zip.NewWriter(j.file)
		}
	} else {
		var ctx context.Context
		ctx, j.cancel = context.WithTimeout(context.Background(), exportTimeout)
		args := []string{"-hide_banner", "-loglevel", "error", "-y", "-filter_threads", "2", "-f", "image2pipe", "-vcodec", "png", "-threads", "2", "-framerate", strconv.Itoa(opts.FPS), "-i", "pipe:0", "-frames:v", strconv.Itoa(opts.Frames), "-an", "-threads", "2", "-vf", "scale=in_range=pc:out_range=tv:out_color_matrix=bt709"}
		if opts.Format == "mp4" {
			args = append(args, "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart")
		} else {
			args = append(args, "-c:v", "prores_ks", "-profile:v", "4", "-pix_fmt", "yuva444p10le", "-alpha_bits", "16", "-vendor", "apl0")
		}
		args = append(args, "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv", j.path)
		j.cmd = exec.CommandContext(ctx, s.ffmpegPath, args...)
		j.cmd.Stderr = &j.stderr
		j.stdin, err = j.cmd.StdinPipe()
		if err == nil {
			err = j.cmd.Start()
		}
		if err == nil {
			j.processDone = make(chan error, 1)
			go func() { j.processDone <- j.cmd.Wait() }()
		}
	}
	if err != nil {
		if j.cancel != nil {
			j.cancel()
		}
		if j.stdin != nil {
			_ = j.stdin.Close()
		}
		if j.file != nil {
			_ = j.file.Close()
		}
		_ = os.Remove(j.path)
		s.mu.Unlock()
		apiError(w, http.StatusInternalServerError, "Could not start the local export: "+err.Error())
		return
	}
	s.jobs[id], s.active = j, j
	s.mu.Unlock()
	jsonResponse(w, http.StatusOK, map[string]string{"id": id})
}

func (s *appServer) releaseActive(j *exportJob) {
	s.mu.Lock()
	if s.active == j {
		s.active = nil
	}
	s.mu.Unlock()
}

func (s *appServer) failJob(j *exportJob) {
	j.state = "failed"
	if j.cancel != nil {
		j.cancel()
	}
	if j.stdin != nil {
		_ = j.stdin.Close()
		j.stdin = nil
	}
	if j.file != nil {
		_ = j.file.Close()
		j.file = nil
	}
	_ = os.Remove(j.path)
	s.releaseActive(j)
}

func (s *appServer) receiveFrame(w http.ResponseWriter, r *http.Request, j *exportJob) {
	r.Body = http.MaxBytesReader(w, r.Body, maxPNGBytes)
	data, err := io.ReadAll(r.Body)
	if err != nil {
		apiError(w, http.StatusRequestEntityTooLarge, "A PNG frame must be at most 16 MiB.")
		return
	}
	config, err := png.DecodeConfig(bytes.NewReader(data))
	if err != nil || config.Width != j.opts.Width || config.Height != j.opts.Height {
		apiError(w, http.StatusBadRequest, "The PNG dimensions must match the export settings.")
		return
	}
	if _, err = png.Decode(bytes.NewReader(data)); err != nil {
		apiError(w, http.StatusBadRequest, "The frame is not a complete PNG image.")
		return
	}
	j.mu.Lock()
	defer j.mu.Unlock()
	if j.state != "receiving" || j.received >= j.opts.Frames {
		apiError(w, http.StatusConflict, "This export is not accepting more frames.")
		return
	}
	if j.archive != nil {
		var entry io.Writer
		entry, err = j.archive.CreateHeader(&zip.FileHeader{Name: fmt.Sprintf("frames/frame_%06d.png", j.received), Method: zip.Store})
		if err == nil {
			_, err = entry.Write(data)
		}
	} else {
		_, err = j.stdin.Write(data)
	}
	if err != nil {
		s.failJob(j)
		apiError(w, http.StatusInternalServerError, "The local encoder could not accept this frame. Start a new export.")
		return
	}
	j.received++
	jsonResponse(w, http.StatusOK, map[string]int{"received": j.received})
}

func (s *appServer) finishExport(w http.ResponseWriter, r *http.Request, j *exportJob) {
	j.mu.Lock()
	defer j.mu.Unlock()
	if j.state == "done" {
		jsonResponse(w, http.StatusOK, map[string]string{"url": "/api/export/" + j.id + "/download", "filename": j.filename})
		return
	}
	if j.state != "receiving" || j.received != j.opts.Frames {
		apiError(w, http.StatusConflict, fmt.Sprintf("Expected %d frames; received %d. Finish uploading every frame first.", j.opts.Frames, j.received))
		return
	}
	j.state = "finishing"
	var err error
	if j.archive != nil {
		var entry io.Writer
		entry, err = j.archive.Create("manifest.json")
		if err == nil {
			err = json.NewEncoder(entry).Encode(map[string]any{
				"schema_version": 1, "generator": "Magic Effects by Magic Hour", "version": version,
				"width": j.opts.Width, "height": j.opts.Height, "fps": j.opts.FPS,
				"alpha": j.opts.Alpha, "frames": j.received, "expected_frames": j.opts.Frames,
				"frame_pattern": "frames/frame_%06d.png", "start_number": 0,
			})
		}
		if closeErr := j.archive.Close(); err == nil {
			err = closeErr
		}
		j.archive = nil
		if closeErr := j.file.Close(); err == nil {
			err = closeErr
		}
		j.file = nil
	} else {
		_ = j.stdin.Close()
		j.stdin = nil
		select {
		case err = <-j.processDone:
		case <-r.Context().Done():
			j.cancel()
			err = r.Context().Err()
		}
		j.cancel()
	}
	if err == nil {
		var info os.FileInfo
		info, err = os.Stat(j.path)
		if err == nil && info.Size() == 0 {
			err = errors.New("the encoder produced an empty file")
		}
	}
	if err != nil {
		s.failJob(j)
		message := "The local export failed."
		if detail := j.stderr.String(); detail != "" {
			message += " " + detail
		}
		apiError(w, http.StatusInternalServerError, message)
		return
	}
	j.state = "done"
	s.releaseActive(j)
	jsonResponse(w, http.StatusOK, map[string]string{"url": "/api/export/" + j.id + "/download", "filename": j.filename})
}

func (s *appServer) download(w http.ResponseWriter, r *http.Request, j *exportJob) {
	j.mu.Lock()
	if j.state != "done" {
		j.mu.Unlock()
		apiError(w, http.StatusConflict, "Finish the export before downloading it.")
		return
	}
	f, err := os.Open(j.path)
	j.mu.Unlock()
	if err != nil {
		apiError(w, http.StatusNotFound, "This export file is no longer available.")
		return
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		apiError(w, http.StatusInternalServerError, "Could not read the local export.")
		return
	}
	w.Header().Set("Content-Disposition", `attachment; filename="`+j.filename+`"`)
	switch j.opts.Format {
	case "png":
		w.Header().Set("Content-Type", "application/zip")
	case "mp4":
		w.Header().Set("Content-Type", "video/mp4")
	case "mov":
		w.Header().Set("Content-Type", "video/quicktime")
	}
	http.ServeContent(w, r, j.filename, info.ModTime(), f)
}

func (s *appServer) removeJob(j *exportJob) {
	// Cancel the owned encoder before waiting for a frame write to release the job lock.
	if j.cancel != nil {
		j.cancel()
	}
	j.mu.Lock()
	if j.stdin != nil {
		_ = j.stdin.Close()
		j.stdin = nil
	}
	if j.archive != nil {
		_ = j.archive.Close()
		j.archive = nil
	}
	if j.file != nil {
		_ = j.file.Close()
		j.file = nil
	}
	j.state = "cancelled"
	_ = os.Remove(j.path)
	j.mu.Unlock()
	s.mu.Lock()
	delete(s.jobs, j.id)
	if s.active == j {
		s.active = nil
	}
	s.mu.Unlock()
}

func (s *appServer) cleanupLoop(ctx context.Context) {
	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case now := <-ticker.C:
			s.mu.Lock()
			var expired []*exportJob
			for _, j := range s.jobs {
				if now.Sub(j.created) >= exportTimeout {
					expired = append(expired, j)
				}
			}
			s.mu.Unlock()
			for _, j := range expired {
				s.removeJob(j)
			}
		}
	}
}

func (s *appServer) close() {
	s.mu.Lock()
	jobs := make([]*exportJob, 0, len(s.jobs))
	for _, j := range s.jobs {
		jobs = append(jobs, j)
		if j.cancel != nil {
			j.cancel()
		}
	}
	s.mu.Unlock()
	for _, j := range jobs {
		s.removeJob(j)
	}
	_ = os.RemoveAll(s.tempDir)
}

func openBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		cmd = exec.Command("open", url)
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	if err := cmd.Start(); err != nil {
		fmt.Println("Open the URL above in your browser.")
		return
	}
	go func() { _ = cmd.Wait() }()
}

func run() error {
	port := flag.Int("port", 0, "local port (0 chooses an available port)")
	noOpen := flag.Bool("no-open", false, "print the local URL without opening a browser")
	flag.Parse()
	if *port < 0 || *port > 65535 {
		return errors.New("port must be between 0 and 65535")
	}
	listener, err := net.Listen("tcp4", fmt.Sprintf("127.0.0.1:%d", *port))
	if err != nil {
		return fmt.Errorf("could not start the local app: %w", err)
	}
	defer listener.Close()
	app, err := newApp(listener.Addr().String())
	if err != nil {
		return err
	}
	defer app.close()
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go app.cleanupLoop(ctx)
	server := &http.Server{Handler: app, ReadHeaderTimeout: 10 * time.Second, ReadTimeout: 60 * time.Second, IdleTimeout: 90 * time.Second, MaxHeaderBytes: 16 << 10}
	go func() {
		<-ctx.Done()
		app.close()
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = server.Shutdown(shutdownCtx)
	}()
	fmt.Printf("Magic Effects by Magic Hour %s\n%s\n", version, app.baseURL)
	fmt.Printf("Local export formats: %s. Press Ctrl+C to close.\n", strings.Join(app.formats, ", "))
	if !*noOpen {
		openBrowser(app.baseURL)
	}
	if err := server.Serve(listener); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}

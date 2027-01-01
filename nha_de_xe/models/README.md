# Mô hình AI biển số (đã train, dùng trực tiếp trong API .NET 10)

| File | Là gì | Nguồn |
|---|---|---|
| `model_a_yolov8n.onnx` | **Model A** – YOLOv8n 1 lớp `bien_so`, đầu vào 1×3×640×640, đầu ra 1×5×8400 | `yolo/model_a.zip` → `runs/model_a/weights/best.onnx` (train Colab 05/11/2026, Ultralytics 8.4, export opset 12) |
| `paddleocr_rec_bien_so.onnx` | **PaddleOCR** PP-OCRv5 mobile rec đã fine-tune biển VN, đọc 1 dòng, đầu vào 1×3×48×W (BGR) | `ocr/ocr_bien_so.zip` → `inference/rec_bien_so/` (Paddle 3.x) chuyển sang ONNX |
| `o_do_obb.onnx` | **AI ô đỗ ô tô** – mô hình DUY NHẤT cho khu ô tô: tự khoanh ô trống và ô có xe trên ảnh cả bãi, khung nghiêng theo ô. YOLO11s-OBB, đầu vào 1×3×1280×1280 (RGB 0..1, letterbox viền 114), đầu ra 1×7×33600 (cx, cy, w, h, điểm trống, điểm có xe, góc xoay) | Bản 2, train 02/01/2027 trên ACPDS + khoảng 1.000 ảnh góc cao của MetaPKLot (PKLot CC BY 4.0, CNRPark-EXT ODbL 1.0), Ultralytics YOLO11 (giấy phép AGPL-3.0) |
| `dict_bien_so.txt` | Từ điển 36 ký tự (0–9, A–Z bỏ W, Đ); chỉ số 0 của mô hình là ký tự trống CTC | `ocr/ocr_bien_so.zip` → `inference/dict_bien_so.txt` |

## Cách chuyển PaddleOCR sang ONNX (để làm lại khi train lại)

```bash
pip install paddlepaddle==3.2.2 paddle2onnx==2.1.0 onnxruntime   # Python 3.12
paddle2onnx --model_dir inference/rec_bien_so --model_filename inference.json \
            --params_filename inference.pdiparams --save_file paddleocr_rec_bien_so.onnx --opset_version 14
```

Đã kiểm: cùng một đầu vào, ONNX và Paddle gốc lệch tối đa 2·10⁻⁶, ký tự đọc ra trùng 100%.

## Pipeline trong code (`backend/src/Modules/AiBienSo/Infrastructure`)

1. `AnhRgb.GiaiMa`: giải mã JPEG/PNG bằng SkiaSharp (libjpeg-turbo, cho ra đúng từng điểm ảnh như OpenCV lúc train), xoay theo EXIF, chặn ảnh > 12 MP.
2. `ModelATimBien`: letterbox 640 (viền 114), RGB/255 → YOLOv8n → lọc điểm ≥ 0,4 (ngưỡng F1 tốt nhất lúc đánh giá) → NMS IoU 0,45.
3. Cắt sát hộp biển. `PaddleOcrDocDong` đọc 2 cách: cả vùng là 1 dòng, và tách đôi theo chiều cao (2 dòng). Cao 48, giữ tỉ lệ, (x/255−0,5)/0,5, giải mã CTC.
4. `QuyTacDocBienSo.ChonCachDoc`: giữ cách cho chuỗi đúng định dạng biển VN; cả hai đúng thì lấy điểm cao hơn.
5. `DocBienSoUseCase`: chỉ tự nhận khi có đúng 1 biển và điểm ≥ 0,8; còn lại trả `canXacNhan = true` kèm ứng viên.

## Kết quả đo (trên máy, CPU)

- OCR, 1.216 biển dân sự của tập val `lp_ocr_dataset_vi`, cách tách đôi giữa: **đúng cả biển 75,7 %** (lúc train báo 76,7 %). Tách theo hàng sáng nhất chỉ được 71,2 % nên không dùng.
- Cả chuỗi Model A → PaddleOCR, 20 ảnh ngẫu nhiên tập test Model A (10 ô tô, 10 xe máy): **đúng 16**, không đoán 2 (biển nghiêng / bị che, chuỗi sai định dạng), **sai 2 nhưng điểm vẫn ≥ 0,9** (51F-598.81 đọc thành 51F5981 vì CTC gộp hai số 8 liền nhau; biển xe máy bị che một phần). ~130 ms/ảnh.
- Lưu ý: tập test của Model A có ảnh gần trùng với tập train (cùng xe nhiều khung hình), nên con số này lạc quan hơn camera thật. Cần đo lại bằng video bãi trường.

## AI ô đỗ (`NhanDienOOnnx`, `TuTimOUseCase`)

Một mô hình vừa tìm ô vừa biết ô trống hay có xe, không cần vẽ tay. Camera thật và trang **Thử ảnh / video** dùng chung.

1. **Tìm ô** (`TimAsync`): lấy khung điểm ≥ 0,4, lọc trùng IoU đa giác 0,4 chung cho cả hai loại (một chỗ chỉ là trống HOẶC có xe).
2. **Nhớ ô**: chỗ nào được khoanh 5 lần quét liên tiếp (khoảng 10 giây) thì gán cho một ô chưa có vị trí của khu, kể cả ô đang trống. Lưu 4 góc ở `o_do.vung_tren_anh`.
3. **Xem ô đã nhớ** (`XemAsync`): lấy khung điểm cao nhất trùng ô đó ≥ 0,5, nhận cả khung điểm thấp (≥ 0,05) để ít bỏ sót. Không thấy khung nào thì ô giữ nguyên trạng thái. Trạng thái mới phải thấy 3 lần liên tiếp mới đổi.

Mỗi ảnh mô hình chỉ chạy một lần cho cả hai việc, khoảng 0,7 đến 0,8 giây trên CPU 4 nhân.

Kết quả chấm từng khung trên một ảnh (khung tính là đúng khi trùng hình ô từ 50 % và đúng trống / có xe):

| Tập test (không dùng lúc train) | Ô trống: tìm được / khoanh đúng | Ô có xe: tìm được / khoanh đúng |
|---|---|---|
| ACPDS, 27 ảnh, mỗi ảnh một góc khác nhau | 74,5 % / 77,9 % | 72,2 % / 82,3 % |
| Góc cao, 2 camera của MetaPKLot, 66 ảnh | 70,1 % / 77,2 % | 79,7 % / 81,0 % |

Chấm lại 12 ảnh mỗi camera góc cao (bản 1 chỉ học ACPDS, ngưỡng 0,3; bản 2 ngưỡng 0,4), ghi tìm được ô trống / tìm được ô có xe:

| Camera | Bản 1 | Bản 2 |
|---|---|---|
| CNRPark camera 8 (cùng bãi với các camera đã học, góc khác) | 3,4 % / 34,4 % | 94,2 % / 98,9 % |
| PKLot UFPR04 (cùng bãi, nhiều cây che) | 1,7 % / 15,6 % | 54,9 % / 47,7 % |

Trên bãi lạ hoàn toàn (ACPDS) bản 2 ngang bản 1.

Bước nhớ ô và xem lại làm kết quả **ổn định** hơn (ô không nhấp nháy), nhưng ô mà mô hình không bao giờ thấy thì vẫn sót.
Hay sai khi: xe che mất ô phía sau, ô xa nhỏ, vạch mờ, cành cây che, ảnh tối.
**Chưa đo trên camera của bãi mình**: phải thử với ảnh thật trước khi tin.

Các mô hình ô đỗ trước đây (phân loại từng ô, tìm xe YOLOX-S, YOLOv8n PKLot) đã bỏ từ 01/01/2027.

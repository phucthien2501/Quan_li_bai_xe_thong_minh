using NhaXe.SharedKernel;

namespace NhaXe.Modules.AiBienSo.Contracts;

/// <summary>Một ô trên ảnh camera: hình chữ nhật bao quanh, tỉ lệ 0..1. Goc: 4 góc thật khi ô nằm nghiêng (null: Admin vẽ khung đứng).</summary>
public record VungOAnh(double X, double Y, double Rong, double Cao, IReadOnlyList<DiemTrenAnh>? Goc = null);

/// <summary>Ô mô hình tự khoanh được, trống hay có xe. Vung luôn có 4 góc.</summary>
public record OTimThay(VungOAnh Vung, bool CoXe, double DoTinCay);

/// <summary>DoTinCay: điểm của mô hình cho chính kết luận đó (0..1).</summary>
public record KetQuaPhanLoaiO(bool CoXe, double DoTinCay);

/// <summary>
/// Module AI ô trống (số 10 trong docs/kien-truc-module.md): một mô hình duy nhất nhìn ảnh cả bãi, vừa tìm ô vừa biết ô trống hay có xe.
/// Gọi cả hai hàm trên cùng một mảng ảnh thì mô hình chỉ chạy một lần. Đặt chung project với AI biển số vì dùng chung ONNX Runtime. Không sở hữu bảng.
/// </summary>
public interface INhanDienO
{
    /// <summary>Mọi ô mô hình thấy rõ trên ảnh, chắc chắn nhất trước.</summary>
    Task<IReadOnlyList<OTimThay>> TimAsync(byte[] anh, CancellationToken ct = default);

    /// <summary>Trạng thái các ô đã biết chỗ, cùng thứ tự với <paramref name="cacO"/>. null: lần này mô hình không thấy ô ở đó (bị che, quá nhỏ, khung vẽ lệch).</summary>
    Task<IReadOnlyList<KetQuaPhanLoaiO?>> XemAsync(byte[] anh, IReadOnlyList<VungOAnh> cacO, CancellationToken ct = default);
}

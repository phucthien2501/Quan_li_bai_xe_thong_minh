namespace NhaXe.SharedKernel;

/// <summary>Một điểm trên ảnh camera, tỉ lệ 0..1 theo chiều rộng / cao (góc ô sát mép có thể vượt ra ngoài một chút).</summary>
public readonly record struct DiemTrenAnh(double X, double Y);

/// <summary>Đa giác lồi trên ảnh (khung nghiêng của ô đỗ): diện tích và phần trùng nhau. Tỉ lệ trùng không đổi khi co giãn ảnh.</summary>
public static class DaGiacAnh
{
    public static double DienTich(IReadOnlyList<DiemTrenAnh> d)
    {
        var s = 0.0;
        for (var i = 0; i < d.Count; i++) { var q = d[(i + 1) % d.Count]; s += d[i].X * q.Y - q.X * d[i].Y; }
        return Math.Abs(s) / 2;
    }

    /// <summary>Diện tích phần chung: cắt a theo từng cạnh của b. Chiều vẽ của b thuận hay ngược đều được.</summary>
    public static double Giao(IReadOnlyList<DiemTrenAnh> a, IReadOnlyList<DiemTrenAnh> b)
    {
        if (a.Max(p => p.X) <= b.Min(p => p.X) || b.Max(p => p.X) <= a.Min(p => p.X) || a.Max(p => p.Y) <= b.Min(p => p.Y) || b.Max(p => p.Y) <= a.Min(p => p.Y)) return 0;
        var chieu = 0.0;
        for (var i = 0; i < b.Count; i++) { var q = b[(i + 1) % b.Count]; chieu += b[i].X * q.Y - q.X * b[i].Y; }
        var chung = a.ToList();
        for (var i = 0; i < b.Count && chung.Count > 0; i++)
        {
            DiemTrenAnh p = b[i], k = b[(i + 1) % b.Count];
            double Phia(DiemTrenAnh q) => Math.Sign(chieu) * ((k.X - p.X) * (q.Y - p.Y) - (k.Y - p.Y) * (q.X - p.X)); // >= 0: phía trong
            var moi = new List<DiemTrenAnh>();
            for (var j = 0; j < chung.Count; j++)
            {
                DiemTrenAnh q = chung[j], r = chung[(j + 1) % chung.Count];
                double dq = Phia(q), dr = Phia(r);
                if (dq >= 0) moi.Add(q);
                if (dq >= 0 != dr >= 0) moi.Add(new(q.X + (r.X - q.X) * dq / (dq - dr), q.Y + (r.Y - q.Y) * dq / (dq - dr)));
            }
            chung = moi;
        }
        return DienTich(chung);
    }

    public static double Iou(IReadOnlyList<DiemTrenAnh> a, IReadOnlyList<DiemTrenAnh> b)
    {
        var giao = Giao(a, b);
        return giao / (DienTich(a) + DienTich(b) - giao + 1e-12);
    }
}

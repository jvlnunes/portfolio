export function stepPath(points) {
    let path = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
    for (let i = 1; i < points.length; i++) {
        path += ` H${points[i].x.toFixed(1)} V${points[i].y.toFixed(1)}`;
    }
    return path;
}

export function smoothPath(points) {
    const n = points.length;
    if (n === 0) return '';
    if (n === 1) return `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;

    const dx = [], dy = [], slopes = [];
    for (let i = 0; i < n - 1; i++) {
        dx[i] = points[i + 1].x - points[i].x;
        dy[i] = (points[i + 1].y - points[i].y) / dx[i];
    }
    slopes[0] = dy[0];
    slopes[n - 1] = dy[n - 2];
    for (let i = 1; i < n - 1; i++) {
        slopes[i] = dy[i - 1] * dy[i] <= 0 ? 0 : (dy[i - 1] + dy[i]) / 2;
    }
    for (let i = 0; i < n - 1; i++) {
        if (dy[i] === 0) {
            slopes[i] = 0;
            slopes[i + 1] = 0;
            continue;
        }
        const a = slopes[i] / dy[i], b = slopes[i + 1] / dy[i], sum = a * a + b * b;
        if (sum > 9) {
            const factor = 3 / Math.sqrt(sum);
            slopes[i] = factor * a * dy[i];
            slopes[i + 1] = factor * b * dy[i];
        }
    }

    let path = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
        const handle = dx[i] / 3;
        path += ` C${(points[i].x + handle).toFixed(1)},${(points[i].y + slopes[i] * handle).toFixed(1)}`
            + ` ${(points[i + 1].x - handle).toFixed(1)},${(points[i + 1].y - slopes[i + 1] * handle).toFixed(1)}`
            + ` ${points[i + 1].x.toFixed(1)},${points[i + 1].y.toFixed(1)}`;
    }
    return path;
}

export function compactar(points) {
    return points.filter((point, index) =>
        index === 0 || index === points.length - 1
        || point.y !== points[index - 1].y || point.y !== points[index + 1].y);
}


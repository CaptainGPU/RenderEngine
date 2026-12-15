// Bone order is shared with the JS adapter. All buffers belong to the caller.
enum Bone { Hips, Spine, Head, LeftArm, LeftThigh, LeftShin, RightArm, RightThigh, RightShin };

extern "C" void skin(const float* xyz, unsigned short* joints, float* weights, unsigned count) {
    for (unsigned i = 0; i < count; ++i) {
        const float x = xyz[3*i], y = xyz[3*i+1];
        const bool left = x < 0;
        unsigned a = Spine, b = Head;
        float t = (y - 1.46f) / 0.18f;
        if (__builtin_fabsf(x) > 0.27f && y > 0.72f && y < 1.58f) {
            b = left ? LeftArm : RightArm;
            t = (__builtin_fabsf(x) - 0.27f) / 0.1f;
        } else if (y < 0.94f) {
            a = left ? LeftShin : RightShin;
            b = left ? LeftThigh : RightThigh;
            t = (y - 0.38f) / 0.2f;
            if (y > 0.76f) {
                a = b;
                b = Hips;
                t = (y - 0.76f) / 0.18f;
            }
        }
        t = t < 0 ? 0 : (t > 1 ? 1 : t);
        joints[4*i] = a;
        joints[4*i+1] = b;
        joints[4*i+2] = joints[4*i+3] = 0;
        weights[4*i] = 1 - t;
        weights[4*i+1] = t;
        weights[4*i+2] = weights[4*i+3] = 0;
    }
}

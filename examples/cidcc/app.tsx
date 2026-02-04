import { useRef, useState, Suspense } from 'react'
import { Canvas, createPortal, useThree } from '@react-three/fiber'
import { Environment, OrbitControls, SoftShadows } from '@react-three/drei'
import { createXRStore, XR, XROrigin, useXRControllerLocomotion, IfInSessionMode, PointerEvents } from '@react-three/xr'
import { Root, Container, Text, setPreferredColorScheme } from '@react-three/uikit'
import { Defaults, colors } from '@react-three/uikit-default'
import { Group } from 'three'

setPreferredColorScheme('dark')

const store = createXRStore({
  emulate: {
    headset: { position: [0, 1.6, 0] },
    controller: {
      left: { position: [-0.3, 1.2, -0.4] },
      right: { position: [0.3, 1.2, -0.4] },
    },
  },
})

// --- Sphere definitions – single source of truth ---
const sphereData = [
  { position: [-1.2, 1.2, -3] as [number, number, number], color: '#4a8fd9', label: 'Ocean', scale: 1 },
  { position: [0, 1.2, -3] as [number, number, number], color: '#e84455', label: 'Ruby', scale: 1.1 },
  { position: [1.2, 1.2, -3] as [number, number, number], color: '#4ecdc4', label: 'Emerald', scale: 1 },
]

// --- Locomotion: thumbstick movement via Meta controllers ---
function Locomotion() {
  const ref = useRef<Group>(null)
  useXRControllerLocomotion(ref)
  return <XROrigin ref={ref} />
}

// --- Portals its children directly into the camera so they move with it ---
function CameraCard({ children }: { children: React.ReactNode }) {
  const { camera } = useThree()
  // (0, 0, -2) in camera-local space = 2 m ahead; panel faces +Z = back toward the user
  return createPortal(<group position={[0, 0, -2]}>{children}</group>, camera)
}

// --- Card UI – no positioning, CameraCard handles that ---
function Card({ color, label, onClose }: { color: string; label: string; onClose: () => void }) {
  return (
    <Defaults>
      <Root anchorY="center" pixelSize={0.002}>
        <Container
          flexDirection="column"
          alignItems="center"
          padding={24}
          gapRow={14}
          backgroundColor={colors.background}
          borderRadius={16}
          borderWidth={3}
          borderColor={color}
          width={240}
        >
          {/* Colored dot — mirrors the sphere */}
          <Container width={36} height={36} borderRadius={18} backgroundColor={color} />

          {/* Title */}
          <Text fontSize={18} fontWeight="semi-bold" color={colors.cardForeground}>
            {label}
          </Text>

          {/* Body */}
          <Text fontSize={13} color={colors.cardForeground} textAlign="center">
            An interactive sphere. Click it again or press Close to dismiss this card.
          </Text>

          {/* Close button – color-matched to the sphere */}
          <Container
            onClick={onClose}
            cursor="pointer"
            paddingY={10}
            paddingX={28}
            borderRadius={8}
            backgroundColor={color}
            hover={{ backgroundOpacity: 0.7 }}
          >
            <Text fontSize={14} fontWeight="semi-bold" color="white">
              Close
            </Text>
          </Container>
        </Container>
      </Root>
    </Defaults>
  )
}

// --- Individual sphere – active state is owned by the parent ---
function Sphere({
  position,
  color,
  scale,
  isActive,
  onToggle,
}: {
  position: [number, number, number]
  color: string
  scale: number
  isActive: boolean
  onToggle: () => void
}) {
  const [hovered, setHovered] = useState(false)

  return (
    <mesh
      position={position}
      scale={isActive ? scale * 1.18 : scale}
      castShadow
      receiveShadow
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onClick={onToggle}
    >
      <sphereGeometry args={[0.45, 64, 64]} />
      <meshStandardMaterial
        color={color}
        roughness={0.2}
        metalness={0.1}
        envMapIntensity={1.4}
        emissive={color}
        emissiveIntensity={isActive ? 0.45 : hovered ? 0.15 : 0}
      />
    </mesh>
  )
}

// --- HTML button styles ---
const buttonStyle: React.CSSProperties = {
  background: 'rgba(15, 15, 25, 0.82)',
  borderRadius: '0.5rem',
  border: '1px solid rgba(255, 255, 255, 0.18)',
  fontWeight: 'bold',
  color: 'white',
  padding: '0.75rem 1.75rem',
  cursor: 'pointer',
  fontSize: '1.125rem',
  backdropFilter: 'blur(6px)',
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
}

export function App() {
  // Only one card open at a time – tracked by label
  const [openLabel, setOpenLabel] = useState<string | null>(null)
  const active = sphereData.find((s) => s.label === openLabel) ?? null

  return (
    <div style={{ width: '100dvw', height: '100dvh', position: 'relative' }}>
      {/* VR / AR entry buttons */}
      <div
        style={{
          position: 'absolute',
          zIndex: 10,
          bottom: '1.5rem',
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          gap: '0.75rem',
        }}
      >
        <button onClick={() => store.enterVR()} style={buttonStyle}>
          Enter VR
        </button>
        <button onClick={() => store.enterAR()} style={buttonStyle}>
          Enter AR
        </button>
      </div>

      <Canvas
        shadows
        gl={{ localClippingEnabled: true }}
        camera={{ position: [0, 1.6, 2], fov: 55 }}
        style={{ width: '100%', height: '100%' }}
      >
        {/* Enables @pmndrs/pointer-events so the uikit card Close button receives clicks */}
        <PointerEvents batchEvents={false} />

        <XR store={store}>
          {/* Desktop orbit controls — disabled once inside a headset session */}
          <IfInSessionMode deny={['immersive-vr', 'immersive-ar']}>
            <OrbitControls target={[0, 1.2, -2]} />
          </IfInSessionMode>

          {/* ---------- Lighting ---------- */}
          <ambientLight intensity={0.4} />

          <directionalLight
            position={[4, 6, 3]}
            intensity={1.8}
            castShadow
            shadow-mapSize={2048}
            shadow-bias={-0.001}
          >
            <orthographicCamera attach="shadow-camera" args={[-6, 6, 6, -6, 0.1, 25]} />
          </directionalLight>

          {/* Cool rim light – adds depth to the far side of the spheres */}
          <pointLight position={[-4, 3, -4]} intensity={0.55} color="#6a8fcc" />

          {/* Warm accent from the right – balances the rim */}
          <pointLight position={[3, 2, -2]} intensity={0.35} color="#ffddaa" />

          <SoftShadows />

          {/* HDRI environment – drives reflections and ambient occlusion */}
          <Suspense fallback={null}>
            <Environment preset="sunset" />
          </Suspense>

          {/* ---------- Ground ---------- */}
          <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, 0, 0]} scale={40}>
            <planeGeometry />
            <meshStandardMaterial color="#3a3a3f" roughness={0.9} metalness={0.05} />
          </mesh>

          {/* ---------- Spheres – clicking one closes any other ---------- */}
          {sphereData.map((s) => (
            <Sphere
              key={s.label}
              position={s.position}
              color={s.color}
              scale={s.scale}
              isActive={openLabel === s.label}
              onToggle={() => setOpenLabel((prev) => (prev === s.label ? null : s.label))}
            />
          ))}

          {/* ---------- Camera-pinned card – rendered once, swaps content ---------- */}
          {active && (
            <CameraCard>
              <Card color={active.color} label={active.label} onClose={() => setOpenLabel(null)} />
            </CameraCard>
          )}

          {/* ---------- Controller locomotion (Meta Quest thumbsticks) ---------- */}
          <Locomotion />
        </XR>
      </Canvas>
    </div>
  )
}

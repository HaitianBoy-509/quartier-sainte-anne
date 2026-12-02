#include "HaitiNeighborhood.h"

#include "Components/StaticMeshComponent.h"
#include "Engine/DirectionalLight.h"
#include "Engine/SkyAtmosphere.h"
#include "Engine/SkyLight.h"
#include "Components/LightComponent.h"
#include "Components/SkyLightComponent.h"
#include "Materials/MaterialInstanceDynamic.h"

AHaitiNeighborhood::AHaitiNeighborhood()
{
	PrimaryActorTick.bCanEverTick = false;
	Root = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	SetRootComponent(Root);
}

void AHaitiNeighborhood::BeginPlay()
{
	Super::BeginPlay();
	Build();
}

void AHaitiNeighborhood::AddBox(UStaticMesh* Cube, UMaterialInterface* Base, const FVector& Location, const FVector& Scale, const FLinearColor& Color, bool bBlocking)
{
	UStaticMeshComponent* Mesh = NewObject<UStaticMeshComponent>(this);
	Mesh->SetStaticMesh(Cube);
	Mesh->SetupAttachment(Root);
	Mesh->SetWorldLocation(Location);
	Mesh->SetWorldScale3D(Scale);
	Mesh->SetMobility(EComponentMobility::Static);
	if (Base)
	{
		UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(Base, this);
		Mid->SetVectorParameterValue(TEXT("Color"), Color);
		Mesh->SetMaterial(0, Mid);
	}
	Mesh->SetCollisionEnabled(bBlocking ? ECollisionEnabled::QueryAndPhysics : ECollisionEnabled::NoCollision);
	Mesh->RegisterComponent();
}

void AHaitiNeighborhood::Build()
{
	UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
	UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
	if (!Cube)
	{
		return;
	}

	UWorld* World = GetWorld();
	World->SpawnActor<ASkyAtmosphere>(FVector::ZeroVector, FRotator::ZeroRotator);
	if (ADirectionalLight* Sun = World->SpawnActor<ADirectionalLight>(FVector(0.f, 0.f, 800.f), FRotator(-48.f, 40.f, 0.f)))
	{
		if (ULightComponent* Light = Sun->GetLightComponent())
		{
			Light->SetMobility(EComponentMobility::Movable);
			Light->SetIntensity(10.f);
			Light->SetCastShadows(true);
		}
	}
	if (ASkyLight* Sky = World->SpawnActor<ASkyLight>())
	{
		if (USkyLightComponent* SkyComp = Cast<USkyLightComponent>(Sky->GetLightComponent()))
		{
			SkyComp->SetMobility(EComponentMobility::Movable);
			SkyComp->bRealTimeCapture = true;
			SkyComp->SetIntensity(1.f);
			SkyComp->RecaptureSky();
		}
	}

	const FLinearColor Ground(FColor(120, 102, 74));
	const FLinearColor Asphalt(FColor(62, 66, 70));
	const FLinearColor Concrete(FColor(190, 184, 172));
	AddBox(Cube, Base, FVector(0.f, 0.f, -10.f), FVector(220.f, 220.f, 0.2f), Ground, true);

	auto Road = [&](float X, float Z, float W, float D)
	{
		AddBox(Cube, Base, FVector(X * 100.f, Z * 100.f, 4.f), FVector(W, D, 0.06f), Asphalt, false);
	};
	Road(0.f, 0.f, 68.f, 6.7f);
	Road(-16.f, 9.4f, 4.4f, 11.f);
	Road(-16.f, -9.35f, 4.4f, 11.5f);
	Road(-16.f, -24.35f, 4.4f, 8.5f);
	Road(0.f, -17.15f, 66.f, 4.4f);

	struct FBlock
	{
		float X;
		float FrontZ;
		float W;
		float D;
		int32 Floors;
		bool bFaceNorth;
		FColor Color;
	};

	const FBlock Blocks[] = {
		{ -27.f, 8.15f, 9.4f, 8.f, 2, false, FColor(197, 107, 72) },
		{ -7.4f, 6.2f, 7.5f, 7.2f, 1, false, FColor(242, 228, 198) },
		{ 3.5f, 8.25f, 7.8f, 8.2f, 2, false, FColor(61, 126, 166) },
		{ 15.5f, 6.2f, 4.5f, 6.2f, 1, false, FColor(221, 214, 203) },
		{ 25.2f, 6.25f, 10.2f, 8.8f, 2, false, FColor(224, 217, 204) },
		{ -27.2f, -6.15f, 9.2f, 7.6f, 1, true, FColor(228, 193, 92) },
		{ -8.7f, -6.15f, 6.3f, 7.3f, 2, true, FColor(246, 242, 234) },
		{ 4.5f, -6.15f, 6.3f, 7.1f, 1, true, FColor(247, 248, 246) },
		{ 23.6f, -6.2f, 11.2f, 8.f, 2, true, FColor(209, 93, 108) },
		{ -26.4f, -20.35f, 11.5f, 7.4f, 1, true, FColor(244, 240, 230) },
		{ -4.6f, -20.35f, 12.6f, 7.2f, 1, true, FColor(247, 243, 234) },
		{ 5.4f, -20.35f, 5.6f, 7.f, 1, true, FColor(126, 170, 106) },
		{ 14.7f, -20.35f, 4.8f, 7.f, 1, true, FColor(231, 211, 161) },
		{ 23.8f, -20.4f, 11.2f, 8.f, 2, true, FColor(234, 215, 180) },
	};

	for (const FBlock& Block : Blocks)
	{
		const float Height = Block.Floors * 3.02f;
		const float CenterZ = Block.bFaceNorth ? Block.FrontZ - Block.D * 0.5f : Block.FrontZ + Block.D * 0.5f;
		AddBox(
			Cube,
			Base,
			FVector(Block.X * 100.f, CenterZ * 100.f, Height * 50.f),
			FVector(Block.W, Block.D, Height),
			FLinearColor(Block.Color),
			true);
		AddBox(
			Cube,
			Base,
			FVector(Block.X * 100.f, CenterZ * 100.f, Height * 100.f + 8.f),
			FVector(Block.W + 0.4f, Block.D + 0.4f, 0.12f),
			FLinearColor(FColor(150, 150, 148)),
			true);
	}

	auto Wall = [&](float X, float Z, float W, float D)
	{
		AddBox(Cube, Base, FVector(X * 100.f, Z * 100.f, 110.f), FVector(W, D, 2.15f), Concrete, true);
	};
	Wall(0.f, 17.2f, 67.8f, 0.18f);
	Wall(0.f, -29.3f, 67.8f, 0.18f);
	Wall(-34.2f, -6.f, 0.18f, 46.5f);
	Wall(33.6f, -6.f, 0.18f, 46.5f);
}

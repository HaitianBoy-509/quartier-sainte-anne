#include "HaitiCharacter.h"

#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/SpringArmComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "UObject/ConstructorHelpers.h"

AHaitiCharacter::AHaitiCharacter()
{
	PrimaryActorTick.bCanEverTick = false;

	GetCapsuleComponent()->InitCapsuleSize(32.f, 88.f);

	bUseControllerRotationPitch = false;
	bUseControllerRotationYaw = false;
	bUseControllerRotationRoll = false;

	UCharacterMovementComponent* Move = GetCharacterMovement();
	Move->bOrientRotationToMovement = true;
	Move->RotationRate = FRotator(0.f, 540.f, 0.f);
	Move->MaxWalkSpeed = 165.f;
	Move->MinAnalogWalkSpeed = 20.f;
	Move->MaxAcceleration = 520.f;
	Move->BrakingDecelerationWalking = 480.f;
	Move->GroundFriction = 8.f;
	Move->JumpZVelocity = 0.f;
	Move->AirControl = 0.15f;
	Move->GravityScale = 1.15f;

	CameraBoom = CreateDefaultSubobject<USpringArmComponent>(TEXT("CameraBoom"));
	CameraBoom->SetupAttachment(RootComponent);
	CameraBoom->TargetArmLength = 380.f;
	CameraBoom->SocketOffset = FVector(0.f, 28.f, 62.f);
	CameraBoom->TargetOffset = FVector(0.f, 0.f, 55.f);
	CameraBoom->bUsePawnControlRotation = true;
	CameraBoom->bDoCollisionTest = true;
	CameraBoom->ProbeSize = 14.f;
	CameraBoom->bEnableCameraLag = true;
	CameraBoom->CameraLagSpeed = 12.f;
	CameraBoom->CameraLagMaxDistance = 70.f;
	CameraBoom->bEnableCameraRotationLag = false;

	FollowCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("FollowCamera"));
	FollowCamera->SetupAttachment(CameraBoom, USpringArmComponent::SocketName);
	FollowCamera->bUsePawnControlRotation = false;
	FollowCamera->FieldOfView = 70.f;
}

void AHaitiCharacter::BeginPlay()
{
	Super::BeginPlay();
	GetCapsuleComponent()->SetHiddenInGame(false);
	BuildVisibleBody();
}

void AHaitiCharacter::BuildVisibleBody()
{
	UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
	UStaticMesh* Sphere = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	if (!Cube || !Sphere)
	{
		return;
	}

	UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
	auto Tint = [this, Base](const FLinearColor& Color)
	{
		if (!Base)
		{
			return static_cast<UMaterialInterface*>(nullptr);
		}
		UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(Base, this);
		Mid->SetVectorParameterValue(TEXT("Color"), Color);
		return static_cast<UMaterialInterface*>(Mid);
	};

	auto Part = [this, Cube](UStaticMesh* Mesh, const FVector& RelativeLocation, const FVector& Scale, UMaterialInterface* Material)
	{
		UStaticMeshComponent* Component = NewObject<UStaticMeshComponent>(this);
		Component->SetStaticMesh(Mesh);
		Component->SetupAttachment(GetCapsuleComponent());
		Component->SetRelativeLocation(RelativeLocation);
		Component->SetRelativeScale3D(Scale);
		if (Material)
		{
			Component->SetMaterial(0, Material);
		}
		Component->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Component->RegisterComponent();
	};

	const FLinearColor Skin = FLinearColor(FColor(107, 64, 48));
	const FLinearColor Shirt = FLinearColor(FColor(36, 63, 102));
	const FLinearColor Pants = FLinearColor(FColor(44, 49, 56));
	const FLinearColor Hair = FLinearColor(FColor(22, 19, 17));

	Part(Cube, FVector(0.f, 0.f, -10.f), FVector(0.42f, 0.22f, 0.55f), Tint(Shirt));
	Part(Cube, FVector(0.f, 0.f, -55.f), FVector(0.18f, 0.18f, 0.7f), Tint(Pants));
	Part(Cube, FVector(12.f, 0.f, -55.f), FVector(0.16f, 0.16f, 0.7f), Tint(Pants));
	Part(Cube, FVector(-12.f, 0.f, -55.f), FVector(0.16f, 0.16f, 0.7f), Tint(Pants));
	Part(Sphere, FVector(8.f, 0.f, 62.f), FVector(0.22f, 0.24f, 0.26f), Tint(Skin));
	Part(Sphere, FVector(8.f, 0.f, 74.f), FVector(0.23f, 0.25f, 0.16f), Tint(Hair));
}

void AHaitiCharacter::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
{
	Super::SetupPlayerInputComponent(PlayerInputComponent);
	PlayerInputComponent->BindAxis(TEXT("MoveForward"), this, &AHaitiCharacter::MoveForward);
	PlayerInputComponent->BindAxis(TEXT("MoveRight"), this, &AHaitiCharacter::MoveRight);
	PlayerInputComponent->BindAxis(TEXT("Turn"), this, &AHaitiCharacter::Turn);
	PlayerInputComponent->BindAxis(TEXT("LookUp"), this, &AHaitiCharacter::LookUp);
	PlayerInputComponent->BindAction(TEXT("Sprint"), IE_Pressed, this, &AHaitiCharacter::StartSprint);
	PlayerInputComponent->BindAction(TEXT("Sprint"), IE_Released, this, &AHaitiCharacter::StopSprint);
}

void AHaitiCharacter::MoveForward(float Value)
{
	if (Controller && !FMath::IsNearlyZero(Value))
	{
		const FRotator Yaw(0.f, Controller->GetControlRotation().Yaw, 0.f);
		AddMovementInput(FRotationMatrix(Yaw).GetUnitAxis(EAxis::X), Value);
	}
}

void AHaitiCharacter::MoveRight(float Value)
{
	if (Controller && !FMath::IsNearlyZero(Value))
	{
		const FRotator Yaw(0.f, Controller->GetControlRotation().Yaw, 0.f);
		AddMovementInput(FRotationMatrix(Yaw).GetUnitAxis(EAxis::Y), Value);
	}
}

void AHaitiCharacter::Turn(float Value)
{
	AddControllerYawInput(Value);
}

void AHaitiCharacter::LookUp(float Value)
{
	AddControllerPitchInput(Value);
}

void AHaitiCharacter::StartSprint()
{
	bSprint = true;
	GetCharacterMovement()->MaxWalkSpeed = 470.f;
}

void AHaitiCharacter::StopSprint()
{
	bSprint = false;
	GetCharacterMovement()->MaxWalkSpeed = 165.f;
}
